import { NextResponse } from "next/server";
import { pool, withTx } from "@/lib/db";
import { requireRole, isResponse, dbError } from "@/lib/auth";
import { logEvent, mongoDb } from "@/lib/mongo";

const CATEGORIES = ["Cooked Food", "Vegetables", "Bakery", "Dairy", "Packaged", "Fruits", "Other"];

// GET /api/donations?q=rice&category=Bakery&urgency=HIGH&mine=1
//  - default: available, unexpired donations (view v_available_donations) with full-text search
//  - mine=1 (DONOR): all of the donor's own donations, any status
export async function GET(req: Request) {
  const s = await requireRole("DONOR", "RECIPIENT", "ADMIN");
  if (isResponse(s)) return s;
  const u = new URL(req.url);
  const q = u.searchParams.get("q")?.trim();
  const category = u.searchParams.get("category");
  const urgency = u.searchParams.get("urgency");
  try {
    if (u.searchParams.get("mine") === "1" && s.role === "DONOR") {
      const r = await pool.query(
        `SELECT fd.donation_id, fd.food_name, fd.food_category, fd.quantity, fd.unit, fd.expiry_at, fd.status,
                remaining_quantity(fd.donation_id) AS remaining_kg
           FROM food_donation fd WHERE fd.donor_id=$1 ORDER BY fd.created_at DESC LIMIT 100`, [s.profileId]);
      return NextResponse.json(r.rows);
    }
    const params: any[] = [];
    const where: string[] = ["remaining_kg > 0"];
    let rank = "0";
    if (q) { params.push(q); where.push(`search_vector @@ websearch_to_tsquery('english',$${params.length})`);
             rank = `ts_rank(search_vector, websearch_to_tsquery('english',$${params.length}))`; }
    if (category && CATEGORIES.includes(category)) { params.push(category); where.push(`food_category=$${params.length}`); }
    if (urgency && ["LOW", "MEDIUM", "HIGH", "CRITICAL"].includes(urgency)) { params.push(urgency); where.push(`urgency=$${params.length}`); }
    const r = await pool.query(
      `SELECT donation_id, donor_name, city, food_name, food_category, description, quantity, unit, remaining_kg,
              expiry_at, status, urgency, ${rank} AS rank
         FROM v_available_donations WHERE ${where.join(" AND ")}
        ORDER BY rank DESC, expiry_at ASC LIMIT 100`, params);
    return NextResponse.json(r.rows);
  } catch (e) { return dbError(e); }
}

export async function POST(req: Request) {
  const s = await requireRole("DONOR");
  if (isResponse(s)) return s;
  const b = await req.json().catch(() => ({}));
  const { foodName, foodCategory, description, quantity, preparedAt, expiryAt } = b;
  const qty = Number(quantity);
  if (typeof foodName !== "string" || !foodName.trim() || !CATEGORIES.includes(foodCategory) ||
      !Number.isFinite(qty) || qty <= 0 || !preparedAt || !expiryAt ||
      !(new Date(expiryAt) > new Date(preparedAt)) || !(new Date(expiryAt) > new Date()))
    return NextResponse.json({ error: "Invalid donation details or expiry time" }, { status: 400 });
  try {
    const id = await withTx(async (c) => {
      const r = await c.query(
        `INSERT INTO food_donation(donor_id,food_name,food_category,description,quantity,unit,prepared_at,expiry_at)
         VALUES($1,$2,$3,$4,$5,'KG',$6,$7) RETURNING donation_id`,
        [s.profileId, foodName.trim(), foodCategory, description || null, qty, preparedAt, expiryAt]);
      return r.rows[0].donation_id as number;
    });
    await logEvent({ donation_id: id, event_type: "DONATION_CREATED", actor_id: s.userId, quantity_kg: qty, category: foodCategory });
    await recordPredictionActual(s.profileId!);
    return NextResponse.json({ donationId: id }, { status: 201 });
  } catch (e) { return dbError(e); }
}

// UPDATE: donor edits quantity/description of an AVAILABLE donation they own (only if nothing requested yet)
export async function PATCH(req: Request) {
  const s = await requireRole("DONOR");
  if (isResponse(s)) return s;
  const { donationId, quantity, description } = await req.json().catch(() => ({}));
  const qty = Number(quantity);
  if (!donationId || !Number.isFinite(qty) || qty <= 0) return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  try {
    const r = await pool.query(
      `UPDATE food_donation SET quantity=$1, description=COALESCE($2,description)
        WHERE donation_id=$3 AND donor_id=$4 AND status='AVAILABLE'
          AND NOT EXISTS (SELECT 1 FROM rescue_request WHERE donation_id=$3 AND status IN ('PENDING','ACCEPTED','FULFILLED'))`,
      [qty, description ?? null, donationId, s.profileId]);
    if (!r.rowCount) return NextResponse.json({ error: "Cannot edit: not yours, not available, or already requested" }, { status: 409 });
    await logEvent({ donation_id: donationId, event_type: "DONATION_UPDATED", actor_id: s.userId });
    return NextResponse.json({ ok: true });
  } catch (e) { return dbError(e); }
}

// DELETE: donor withdraws a donation. If it has no requests it is removed; otherwise it is marked CANCELLED.
export async function DELETE(req: Request) {
  const s = await requireRole("DONOR");
  if (isResponse(s)) return s;
  const id = Number(new URL(req.url).searchParams.get("id"));
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });
  try {
    const out = await withTx(async (c) => {
      const own = await c.query(`SELECT status FROM food_donation WHERE donation_id=$1 AND donor_id=$2 FOR UPDATE`, [id, s.profileId]);
      if (!own.rowCount) return "NOT_FOUND";
      const refs = await c.query(`SELECT 1 FROM rescue_request WHERE donation_id=$1 LIMIT 1`, [id]);
      if (!refs.rowCount) {
        await c.query(`DELETE FROM donation_status_audit WHERE donation_id=$1`, [id]);
        await c.query(`DELETE FROM food_donation WHERE donation_id=$1`, [id]);
        return "DELETED";
      }
      await c.query(`UPDATE rescue_request SET status='CANCELLED', note='Donation withdrawn' WHERE donation_id=$1 AND status IN ('PENDING','ACCEPTED')`, [id]);
      await c.query(`UPDATE food_donation SET status='CANCELLED' WHERE donation_id=$1 AND status IN ('AVAILABLE','RESERVED')`, [id]);
      return "CANCELLED";
    });
    if (out === "NOT_FOUND") return NextResponse.json({ error: "Donation not found" }, { status: 404 });
    await logEvent({ donation_id: id, event_type: "DONATION_" + out, actor_id: s.userId });
    return NextResponse.json({ result: out });
  } catch (e) { return dbError(e); }
}

/** When a donor lists food, compare today's real total with their latest prediction (stored in MongoDB). */
async function recordPredictionActual(donorId: number) {
  try {
    const db = await mongoDb();
    const pred = await db.collection("prediction_results").findOne(
      { donor_id: donorId, created_at: { $gte: new Date(Date.now() - 24 * 3600_000) }, evaluated: { $ne: true } },
      { sort: { created_at: -1 } });
    if (!pred) return;
    const r = await pool.query(
      `SELECT COALESCE(SUM(quantity),0) AS t FROM food_donation WHERE donor_id=$1 AND created_at::date=CURRENT_DATE`, [donorId]);
    const actual = Number(r.rows[0].t);
    await db.collection("prediction_history").insertOne({
      donor_id: donorId, predicted_quantity: pred.predicted_surplus_kg, actual_quantity: actual,
      absolute_error: Math.abs(pred.predicted_surplus_kg - actual), model_version: pred.model_version, created_at: new Date() });
    await db.collection("prediction_results").updateOne({ _id: pred._id }, { $set: { evaluated: true } });
  } catch { /* MongoDB optional at runtime */ }
}
