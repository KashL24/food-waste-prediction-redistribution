import { NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { mongoDb } from "@/lib/mongo";
import { requireRole, isResponse } from "@/lib/auth";

// POST { foodCategory }: features are derived from the donor's real history in PostgreSQL,
// sent to the Python ML service, and the result is stored in MongoDB.
export async function POST(req: Request) {
  const s = await requireRole("DONOR");
  if (isResponse(s)) return s;
  const { foodCategory } = await req.json().catch(() => ({}));
  try {
    const h = await pool.query(
      `SELECT COALESCE(AVG(day_total),0) AS hist_avg FROM (
         SELECT SUM(quantity) AS day_total FROM food_donation
          WHERE donor_id=$1 AND created_at > NOW() - INTERVAL '90 days' GROUP BY created_at::date) t`, [s.profileId]);
    const w = await pool.query(
      `SELECT COALESCE(SUM(quantity),0)/7.0 AS prev_week FROM food_donation
        WHERE donor_id=$1 AND created_at > NOW() - INTERVAL '7 days'`, [s.profileId]);
    const now = new Date();
    const input = {
      donor_id: s.profileId, day_of_week: (now.getDay() + 6) % 7, month: now.getMonth() + 1,
      food_category: foodCategory || "Cooked Food",
      historical_average: Number(h.rows[0].hist_avg) || 10, previous_week_surplus: Number(w.rows[0].prev_week) || 10,
    };
    const base = process.env.ML_SERVICE_URL || "http://localhost:8000";
    const r = await fetch(`${base}/predict`, { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input), cache: "no-store", signal: AbortSignal.timeout(5000) });
    const result = await r.json();
    if (!r.ok) return NextResponse.json({ error: result.detail || "Prediction failed" }, { status: r.status });
    try {
      const db = await mongoDb();
      await db.collection("prediction_results").insertOne({ ...result, features: input, created_at: new Date() });
    } catch { /* store is best-effort */ }
    return NextResponse.json(result);
  } catch { return NextResponse.json({ error: "Prediction service unavailable" }, { status: 503 }); }
}

// GET: the donor's recent predictions + prediction-vs-actual error summary (MongoDB aggregation)
export async function GET() {
  const s = await requireRole("DONOR");
  if (isResponse(s)) return s;
  try {
    const db = await mongoDb();
    const recent = await db.collection("prediction_results").find({ donor_id: s.profileId }, { projection: { _id: 0, features: 0 } })
      .sort({ created_at: -1 }).limit(5).toArray();
    const err = await db.collection("prediction_history").aggregate([
      { $match: { donor_id: s.profileId } },
      { $group: { _id: "$donor_id", n: { $sum: 1 }, mae: { $avg: "$absolute_error" } } }]).toArray();
    return NextResponse.json({ recent, accuracy: err[0] ?? null });
  } catch { return NextResponse.json({ recent: [], accuracy: null, warning: "MongoDB unavailable" }); }
}
