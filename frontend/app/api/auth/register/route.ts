import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { withTx } from "@/lib/db";
import { dbError } from "@/lib/auth";

// Public self-registration: only DONOR and RECIPIENT. Pickup agents are created by an admin (/api/admin/agents).
export async function POST(req: Request) {
  const b = await req.json().catch(() => ({}));
  const { name, email, password, role, organization, address, city, phone, orgType } = b;
  if (!["DONOR", "RECIPIENT"].includes(role)) return NextResponse.json({ error: "Invalid role" }, { status: 400 });
  if (typeof name !== "string" || !name.trim() || typeof email !== "string" || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))
    return NextResponse.json({ error: "Valid name and email required" }, { status: 400 });
  if (typeof password !== "string" || password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password))
    return NextResponse.json({ error: "Password must be 8+ characters with letters and digits" }, { status: 400 });
  if (!organization || !address || !city) return NextResponse.json({ error: "Organisation, address and city required" }, { status: 400 });
  try {
    const hash = await bcrypt.hash(password, 10);
    await withTx(async (c) => {
      const u = await c.query(`INSERT INTO app_user(name,email,password_hash,phone,role) VALUES($1,$2,$3,$4,$5) RETURNING user_id`,
        [name.trim(), email.toLowerCase(), hash, phone || null, role]);
      const l = await c.query(`INSERT INTO location(address,city) VALUES($1,$2) RETURNING location_id`, [address, city]);
      if (role === "DONOR")
        await c.query(`INSERT INTO donor(user_id,location_id,organization_name,donor_type) VALUES($1,$2,$3,$4)`,
          [u.rows[0].user_id, l.rows[0].location_id, organization, orgType || "OTHER"]);
      else
        await c.query(`INSERT INTO recipient(user_id,location_id,organization_name,recipient_type) VALUES($1,$2,$3,$4)`,
          [u.rows[0].user_id, l.rows[0].location_id, organization, orgType || "OTHER"]);
    });
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (e) { return dbError(e); }
}
