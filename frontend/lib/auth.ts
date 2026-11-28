import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";

export type Role = "DONOR" | "RECIPIENT" | "PICKUP_AGENT" | "ADMIN";
export interface Session { userId: number; role: Role; name: string; profileId: number | null }

export const COOKIE = "fr_session";

function secret() {
  const s = process.env.JWT_SECRET;
  if (!s || s.length < 32) throw new Error("JWT_SECRET must be set (>= 32 chars). See .env.example");
  return new TextEncoder().encode(s);
}

export async function signSession(s: Session) {
  return new SignJWT({ ...s }).setProtectedHeader({ alg: "HS256" })
    .setIssuedAt().setExpirationTime("8h").sign(secret());
}

export async function verifyToken(token: string): Promise<Session | null> {
  try {
    const { payload } = await jwtVerify(token, secret());
    return payload as unknown as Session;
  } catch { return null; }
}

export async function getSession(): Promise<Session | null> {
  const t = cookies().get(COOKIE)?.value;
  return t ? verifyToken(t) : null;
}

/** Returns the session, or a ready-made 401/403 response. */
export async function requireRole(...roles: Role[]): Promise<Session | NextResponse> {
  const s = await getSession();
  if (!s) return NextResponse.json({ error: "Please log in" }, { status: 401 });
  if (roles.length && !roles.includes(s.role))
    return NextResponse.json({ error: "Forbidden for your role" }, { status: 403 });
  return s;
}
export const isResponse = (x: unknown): x is NextResponse => x instanceof NextResponse;

/** Map database errors to safe client messages (no stack traces / SQL leaked). */
export function dbError(e: any) {
  if (e?.code === "P0001") return NextResponse.json({ error: e.message }, { status: 400 });      // our RAISE EXCEPTION
  if (e?.code === "23505") return NextResponse.json({ error: "Already exists" }, { status: 409 });
  if (typeof e?.code === "string" && e.code.startsWith("23"))
    return NextResponse.json({ error: "Rejected by database integrity rules" }, { status: 400 });
  console.error(e);
  return NextResponse.json({ error: "Server error" }, { status: 500 });
}

export const dashboardFor = (r: Role) =>
  ({ DONOR: "/donor", RECIPIENT: "/recipient", PICKUP_AGENT: "/agent", ADMIN: "/admin" }[r]);
