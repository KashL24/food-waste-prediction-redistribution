import { NextResponse } from "next/server";
import { pool, withTx } from "@/lib/db";
import { requireRole, isResponse, dbError } from "@/lib/auth";
import { logEvent } from "@/lib/mongo";

// GET: role-scoped list of requests (view v_request_details)
export async function GET() {
  const s = await requireRole("DONOR", "RECIPIENT", "ADMIN");
  if (isResponse(s)) return s;
  const scope = s.role === "DONOR" ? "WHERE donor_id=$1" : s.role === "RECIPIENT" ? "WHERE recipient_id=$1" : "WHERE $1::int IS NULL";
  try {
    const r = await pool.query(`SELECT * FROM v_request_details ${scope} ORDER BY request_date DESC LIMIT 200`,
      [s.role === "ADMIN" ? null : s.profileId]);
    return NextResponse.json(r.rows);
  } catch (e) { return dbError(e); }
}

// POST: recipient requests a quantity. Capacity is enforced inside the DB trigger (row lock) as well.
export async function POST(req: Request) {
  const s = await requireRole("RECIPIENT");
  if (isResponse(s)) return s;
  const { donationId, requestedQuantity } = await req.json().catch(() => ({}));
  const qty = Number(requestedQuantity);
  if (!Number.isInteger(donationId) || !Number.isFinite(qty) || qty <= 0)
    return NextResponse.json({ error: "Invalid request details" }, { status: 400 });
  try {
    const id = await withTx(async (c) => {
      const r = await c.query(
        `INSERT INTO rescue_request(recipient_id,donation_id,requested_quantity) VALUES($1,$2,$3) RETURNING request_id`,
        [s.profileId, donationId, qty]);
      return r.rows[0].request_id as number;
    });
    await logEvent({ donation_id: donationId, request_id: id, event_type: "REQUEST_CREATED", actor_id: s.userId, quantity_kg: qty });
    return NextResponse.json({ requestId: id }, { status: 201 });
  } catch (e) { return dbError(e); }
}

// PATCH: { requestId, action: ACCEPT | REJECT } (donor)  |  CANCEL (recipient)  |  ASSIGN + agentUserId (admin)
export async function PATCH(req: Request) {
  const s = await requireRole("DONOR", "RECIPIENT", "ADMIN");
  if (isResponse(s)) return s;
  const { requestId, action, agentUserId } = await req.json().catch(() => ({}));
  if (!Number.isInteger(requestId)) return NextResponse.json({ error: "requestId required" }, { status: 400 });
  try {
    if (s.role === "DONOR" && (action === "ACCEPT" || action === "REJECT")) {
      const decision = action === "ACCEPT" ? "ACCEPTED" : "REJECTED";
      await pool.query("CALL sp_review_request($1,$2,$3)", [requestId, s.userId, decision]);
      await logEvent({ request_id: requestId, event_type: "REQUEST_" + decision, actor_id: s.userId });
    } else if (s.role === "RECIPIENT" && action === "CANCEL") {
      const r = await pool.query(
        `UPDATE rescue_request SET status='CANCELLED' WHERE request_id=$1 AND recipient_id=$2 AND status IN ('PENDING','ACCEPTED')
           AND NOT EXISTS (SELECT 1 FROM pickup WHERE request_id=$1)`, [requestId, s.profileId]);
      if (!r.rowCount) return NextResponse.json({ error: "Cannot cancel this request" }, { status: 409 });
      await logEvent({ request_id: requestId, event_type: "REQUEST_CANCELLED", actor_id: s.userId });
    } else if (s.role === "ADMIN" && action === "ASSIGN" && Number.isInteger(agentUserId)) {
      await pool.query("CALL sp_assign_pickup($1,$2)", [requestId, agentUserId]);
      await logEvent({ request_id: requestId, event_type: "PICKUP_ASSIGNED", actor_id: s.userId, agent_user_id: agentUserId });
    } else return NextResponse.json({ error: "Action not allowed for your role" }, { status: 403 });
    return NextResponse.json({ ok: true });
  } catch (e) { return dbError(e); }
}
