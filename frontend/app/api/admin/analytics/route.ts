import { NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { mongoDb } from "@/lib/mongo";
import { requireRole, isResponse, dbError } from "@/lib/auth";

export async function GET() {
  const s = await requireRole("ADMIN");
  if (isResponse(s)) return s;
  try {
    const kpi = await pool.query(`SELECT
      (SELECT COUNT(*) FROM food_donation) AS total_donations,
      (SELECT COALESCE(SUM(quantity),0) FROM food_donation) AS total_food_kg,
      (SELECT COALESCE(SUM(requested_quantity),0) FROM rescue_request WHERE status='FULFILLED') AS rescued_kg,
      (SELECT COUNT(*) FROM rescue_request WHERE status='PENDING') AS pending_requests,
      (SELECT COUNT(*) FROM pickup WHERE status='DELIVERED') AS completed_pickups,
      (SELECT COUNT(*) FROM food_donation WHERE status='EXPIRED' OR (status='AVAILABLE' AND expiry_at<=NOW())) AS expired_donations`);
    const byCategory = await pool.query(
      `SELECT food_category, COUNT(*)::int AS donations, SUM(quantity)::float AS total_kg,
              COUNT(*) FILTER (WHERE status='EXPIRED')::int AS expired
         FROM food_donation GROUP BY food_category HAVING COUNT(*) > 0 ORDER BY total_kg DESC`);
    const topDonors = await pool.query(
      `SELECT d.organization_name, COALESCE(SUM(r.requested_quantity),0)::float AS rescued_kg,
              RANK() OVER (ORDER BY COALESCE(SUM(r.requested_quantity),0) DESC) AS rank
         FROM donor d LEFT JOIN food_donation fd ON fd.donor_id=d.donor_id
         LEFT JOIN rescue_request r ON r.donation_id=fd.donation_id AND r.status='FULFILLED'
        GROUP BY d.organization_name ORDER BY rescued_kg DESC LIMIT 5`);
    const audit = await pool.query(`SELECT * FROM donation_status_audit ORDER BY audit_id DESC LIMIT 8`);
    const agents = await pool.query(`SELECT user_id, name FROM app_user WHERE role='PICKUP_AGENT' ORDER BY name`);
    let events: any[] = [], predictionError: any[] = [], mongo = true;
    try {
      const db = await mongoDb();   // NoSQL aggregation pipelines
      events = await db.collection("donation_events").aggregate([
        { $group: { _id: "$event_type", count: { $sum: 1 }, last: { $max: "$timestamp" } } },
        { $sort: { count: -1 } }]).toArray();
      predictionError = await db.collection("prediction_history").aggregate([
        { $group: { _id: "$donor_id", predictions: { $sum: 1 }, mae: { $avg: "$absolute_error" } } },
        { $sort: { mae: 1 } }]).toArray();
    } catch { mongo = false; }
    return NextResponse.json({ kpi: kpi.rows[0], byCategory: byCategory.rows, topDonors: topDonors.rows,
      audit: audit.rows, agents: agents.rows, events, predictionError, mongo });
  } catch (e) { return dbError(e); }
}
