import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { pool } from "@/lib/db";
import { requireRole, isResponse, dbError } from "@/lib/auth";
import { logEvent } from "@/lib/mongo";

// Admin-only: list and create pickup agents (role PICKUP_AGENT lives in app_user; no profile table needed).
export async function GET() {
  const s = await requireRole("ADMIN");
  if (isResponse(s)) return s;
  try {
    const r = await pool.query(
      `SELECT u.user_id, u.name, u.email, u.phone, u.created_at,
              COUNT(p.pickup_id) FILTER (WHERE p.status IN ('ASSIGNED','PICKED_UP'))::int AS active_pickups,
              COUNT(p.pickup_id) FILTER (WHERE p.status = 'DELIVERED')::int AS delivered
         FROM app_user u LEFT JOIN pickup p ON p.agent_user_id = u.user_id
        WHERE u.role = 'PICKUP_AGENT' GROUP BY u.user_id ORDER BY u.name`);
    return NextResponse.json(r.rows);
  } catch (e) { return dbError(e); }
}

export async function POST(req: Request) {
  const s = await requireRole("ADMIN");
  if (isResponse(s)) return s;
  const { name, email, password, phone } = await req.json().catch(() => ({}));
  if (typeof name !== "string" || !name.trim() || typeof email !== "string" || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))
    return NextResponse.json({ error: "Valid name and email required" }, { status: 400 });
  if (typeof password !== "string" || password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password))
    return NextResponse.json({ error: "Password must be 8+ characters with letters and digits" }, { status: 400 });
  try {
    const hash = await bcrypt.hash(password, 10);
    const r = await pool.query(
      `INSERT INTO app_user(name,email,password_hash,phone,role) VALUES($1,$2,$3,$4,'PICKUP_AGENT') RETURNING user_id`,
      [name.trim(), email.toLowerCase(), hash, phone || null]);
    await logEvent({ event_type: "AGENT_CREATED", actor_id: s.userId, agent_user_id: r.rows[0].user_id });
    return NextResponse.json({ userId: r.rows[0].user_id }, { status: 201 });
  } catch (e) { return dbError(e); }
}
