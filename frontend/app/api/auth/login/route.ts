import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { pool } from "@/lib/db";
import { COOKIE, signSession, dashboardFor, Role } from "@/lib/auth";

// Simple in-memory brute-force throttle: 5 failures / 15 min per ip+email.
const fails = new Map<string, { n: number; until: number }>();

export async function POST(req: Request) {
  const { email, password } = await req.json().catch(() => ({}));
  if (typeof email !== "string" || typeof password !== "string" || !email || !password)
    return NextResponse.json({ error: "Email and password required" }, { status: 400 });
  const key = (req.headers.get("x-forwarded-for") || "local") + "|" + email.toLowerCase();
  const f = fails.get(key);
  if (f && f.n >= 5 && f.until > Date.now())
    return NextResponse.json({ error: "Too many attempts. Try again later." }, { status: 429 });

  const r = await pool.query(
    `SELECT u.user_id,u.name,u.role,u.password_hash,
            COALESCE(d.donor_id, rc.recipient_id) AS profile_id
       FROM app_user u LEFT JOIN donor d ON d.user_id=u.user_id
       LEFT JOIN recipient rc ON rc.user_id=u.user_id WHERE lower(u.email)=lower($1)`, [email]);
  const u = r.rows[0];
  // compare against a dummy hash when user is missing so timing doesn't reveal accounts
  const ok = await bcrypt.compare(password, u?.password_hash ?? "$2a$10$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvali");
  if (!u || !ok) {
    fails.set(key, { n: (f?.n ?? 0) + 1, until: Date.now() + 15 * 60_000 });
    return NextResponse.json({ error: "Invalid email or password" }, { status: 401 });
  }
  fails.delete(key);
  const token = await signSession({ userId: u.user_id, role: u.role as Role, name: u.name, profileId: u.profile_id ?? null });
  const res = NextResponse.json({ role: u.role, redirect: dashboardFor(u.role) });
  res.cookies.set(COOKIE, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 8 * 3600 });
  return res;
}
