import { NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { requireRole, isResponse, dbError } from "@/lib/auth";
import { logEvent } from "@/lib/mongo";

export async function GET() {
  const s = await requireRole("PICKUP_AGENT", "ADMIN");
  if (isResponse(s)) return s;
  try {
    const r = await pool.query(
      `SELECT p.pickup_id, p.status, p.pickup_time, p.delivery_time, v.request_id, v.food_name, v.requested_quantity,
              v.donor_name, v.recipient_name, v.expiry_at
         FROM pickup p JOIN v_request_details v ON v.request_id=p.request_id
        WHERE ($1::int IS NULL OR p.agent_user_id=$1) ORDER BY p.pickup_id DESC`,
      [s.role === "ADMIN" ? null : s.userId]);
    return NextResponse.json(r.rows);
  } catch (e) { return dbError(e); }
}

// PATCH { pickupId, status }  ASSIGNED -> PICKED_UP -> DELIVERED (or FAILED)
const NEXT: Record<string, string[]> = { ASSIGNED: ["PICKED_UP", "FAILED"], PICKED_UP: ["DELIVERED", "FAILED"] };
export async function PATCH(req: Request) {
  const s = await requireRole("PICKUP_AGENT");
  if (isResponse(s)) return s;
  const { pickupId, status } = await req.json().catch(() => ({}));
  if (!Number.isInteger(pickupId) || typeof status !== "string") return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  try {
    const cur = await pool.query(`SELECT status FROM pickup WHERE pickup_id=$1 AND agent_user_id=$2`, [pickupId, s.userId]);
    if (!cur.rowCount) return NextResponse.json({ error: "Pickup not found" }, { status: 404 });
    if (!(NEXT[cur.rows[0].status] || []).includes(status))
      return NextResponse.json({ error: `Cannot move from ${cur.rows[0].status} to ${status}` }, { status: 400 });
    await pool.query(`UPDATE pickup SET status=$1 WHERE pickup_id=$2`, [status, pickupId]);
    await logEvent({ pickup_id: pickupId, event_type: "PICKUP_" + status, actor_id: s.userId });
    return NextResponse.json({ ok: true });
  } catch (e) { return dbError(e); }
}
