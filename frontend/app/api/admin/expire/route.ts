import { NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { requireRole, isResponse, dbError } from "@/lib/auth";
import { logEvent } from "@/lib/mongo";

export async function POST() {
  const s = await requireRole("ADMIN");
  if (isResponse(s)) return s;
  try {
    const r = await pool.query("SELECT sp_expire_overdue() AS n");
    await logEvent({ event_type: "EXPIRY_SWEEP", actor_id: s.userId, expired: r.rows[0].n });
    return NextResponse.json({ expired: r.rows[0].n });
  } catch (e) { return dbError(e); }
}
