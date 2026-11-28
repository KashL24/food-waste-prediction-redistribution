// End-to-end API tests. Requires: PostgreSQL seeded (database/*.sql), `npm run dev` running on :3000,
// ML service on :8000. MongoDB is optional (events are best-effort). Run: npm test
import test from "node:test";
import assert from "node:assert/strict";

const BASE = process.env.BASE_URL || "http://localhost:3000";
const PW = "Password@123";

async function login(email, password = PW) {
  const r = await fetch(BASE + "/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password }) });
  const cookie = (r.headers.get("set-cookie") || "").split(";")[0];
  return { status: r.status, cookie, body: await r.json() };
}
async function call(cookie, method, url, body) {
  const r = await fetch(BASE + url, { method, headers: { "Content-Type": "application/json", Cookie: cookie || "" }, body: body ? JSON.stringify(body) : undefined, redirect: "manual" });
  let data = null; try { data = await r.json(); } catch {}
  return { status: r.status, data };
}
const iso = (h) => new Date(Date.now() + h * 3600_000).toISOString();
const S = {};

test("T-A1 login succeeds for each of the 4 roles and rejects wrong password", async () => {
  for (const [k, e] of [["donor", "donor@example.com"], ["rec", "recipient@example.com"], ["agent", "agent@example.com"], ["admin", "admin@example.com"]]) {
    const r = await login(e); assert.equal(r.status, 200); S[k] = r.cookie;
  }
  assert.equal((await login("donor@example.com", "wrong")).status, 401);
  assert.equal((await login("nobody@example.com")).status, 401);
});

test("T-A2 unauthenticated API call is rejected (401)", async () => {
  assert.equal((await call("", "GET", "/api/donations")).status, 401);
});

test("T-A3 role-based authorization (403)", async () => {
  assert.equal((await call(S.rec, "POST", "/api/donations", { foodName: "x" })).status, 403);
  assert.equal((await call(S.donor, "GET", "/api/admin/analytics")).status, 403);
  assert.equal((await call(S.rec, "GET", "/api/pickups")).status, 403);
});

test("T-A4 page protection: /admin redirects anonymous and wrong-role users", async () => {
  const anon = await fetch(BASE + "/admin", { redirect: "manual" }); assert.equal(anon.status, 307);
  const wrong = await fetch(BASE + "/admin", { redirect: "manual", headers: { Cookie: S.donor } }); assert.equal(wrong.status, 307);
  const ok = await fetch(BASE + "/admin", { redirect: "manual", headers: { Cookie: S.admin } }); assert.equal(ok.status, 200);
});

test("T-A5 registration: validation, hashing, duplicate email", async () => {
  const email = `t${Date.now()}@example.com`;
  const body = { role: "DONOR", name: "Test", email, password: "abc12345", organization: "T Org", address: "1 St", city: "Pune", orgType: "CATERER" };
  assert.equal((await call("", "POST", "/api/auth/register", { ...body, password: "short" })).status, 400);
  assert.equal((await call("", "POST", "/api/auth/register", { ...body, role: "ADMIN" })).status, 400);
  assert.equal((await call("", "POST", "/api/auth/register", body)).status, 201);
  assert.equal((await call("", "POST", "/api/auth/register", body)).status, 409);
  assert.equal((await login(email, "abc12345")).status, 200);
});

test("T-A6 donation validation (negative qty, expiry before prep, past expiry)", async () => {
  const ok = { foodName: "Test rice pulao", foodCategory: "Cooked Food", description: "spicy rice", quantity: 15, preparedAt: iso(-1), expiryAt: iso(8) };
  assert.equal((await call(S.donor, "POST", "/api/donations", { ...ok, quantity: -5 })).status, 400);
  assert.equal((await call(S.donor, "POST", "/api/donations", { ...ok, expiryAt: iso(-3) })).status, 400);
  assert.equal((await call(S.donor, "POST", "/api/donations", { ...ok, foodCategory: "Poison" })).status, 400);
  const r = await call(S.donor, "POST", "/api/donations", ok); assert.equal(r.status, 201); S.don = r.data.donationId;
});

test("T-A7 full-text search finds the new donation; category/urgency filters work", async () => {
  const r = await call(S.rec, "GET", "/api/donations?q=pulao"); assert.equal(r.status, 200);
  assert.ok(r.data.some((x) => x.donation_id === S.don));
  const none = await call(S.rec, "GET", "/api/donations?q=zzzzqqq"); assert.equal(none.data.length, 0);
  const cat = await call(S.rec, "GET", "/api/donations?category=Bakery"); assert.ok(cat.data.every((x) => x.food_category === "Bakery"));
});

test("T-A8 over-booking rejected; concurrent requests cannot exceed quantity (row lock)", async () => {
  assert.equal((await call(S.rec, "POST", "/api/requests", { donationId: S.don, requestedQuantity: 99 })).status, 400);
  const results = await Promise.all(Array.from({ length: 5 }, () => call(S.rec, "POST", "/api/requests", { donationId: S.don, requestedQuantity: 10 })));
  const okCount = results.filter((r) => r.status === 201).length;
  assert.equal(okCount, 1, "exactly one 10kg request fits into 15kg");
  S.req = results.find((r) => r.status === 201).data.requestId;
});

test("T-A9 only the owning donor can review a request; accept works", async () => {
  const other = await login("donor2@example.com"); 
  assert.equal((await call(other.cookie, "PATCH", "/api/requests", { requestId: S.req, action: "ACCEPT" })).status, 400);
  assert.equal((await call(S.donor, "PATCH", "/api/requests", { requestId: S.req, action: "ACCEPT" })).status, 200);
  assert.equal((await call(S.donor, "PATCH", "/api/requests", { requestId: S.req, action: "ACCEPT" })).status, 400);
});

test("T-A10 admin assigns agent; agent cannot skip states; delivery cascades to FULFILLED/DISTRIBUTED", async () => {
  const agent = (await call(S.agent, "GET", "/api/auth/me")).data.userId;   // the agent we log in as
  assert.equal((await call(S.admin, "PATCH", "/api/requests", { requestId: S.req, action: "ASSIGN", agentUserId: agent })).status, 200);
  const list = await call(S.agent, "GET", "/api/pickups"); const p = list.data.find((x) => x.request_id === S.req); assert.ok(p);
  assert.equal((await call(S.agent, "PATCH", "/api/pickups", { pickupId: p.pickup_id, status: "DELIVERED" })).status, 400);
  assert.equal((await call(S.agent, "PATCH", "/api/pickups", { pickupId: p.pickup_id, status: "PICKED_UP" })).status, 200);
  assert.equal((await call(S.agent, "PATCH", "/api/pickups", { pickupId: p.pickup_id, status: "DELIVERED" })).status, 200);
  const reqs = await call(S.rec, "GET", "/api/requests"); assert.equal(reqs.data.find((r) => r.request_id === S.req).request_status, "FULFILLED");
});

test("T-A11 donor can edit/withdraw; donation with no requests is deleted", async () => {
  const mk = await call(S.donor, "POST", "/api/donations", { foodName: "Temp item", foodCategory: "Fruits", quantity: 3, preparedAt: iso(-1), expiryAt: iso(5) });
  const id = mk.data.donationId;
  assert.equal((await call(S.donor, "PATCH", "/api/donations", { donationId: id, quantity: 4 })).status, 200);
  const del = await call(S.donor, "DELETE", "/api/donations?id=" + id); assert.equal(del.data.result, "DELETED");
  // a donation that already has a request is CANCELLED (not deleted) and its open requests are cancelled; the audit trigger logs it
  const mk2 = await call(S.donor, "POST", "/api/donations", { foodName: "Temp item 2", foodCategory: "Fruits", quantity: 3, preparedAt: iso(-1), expiryAt: iso(5) });
  assert.equal((await call(S.rec, "POST", "/api/requests", { donationId: mk2.data.donationId, requestedQuantity: 1 })).status, 201);
  assert.equal((await call(S.donor, "DELETE", "/api/donations?id=" + mk2.data.donationId)).data.result, "CANCELLED");
});

test("T-A12 analytics returns KPIs, category chart data and audit trail", async () => {
  const a = await call(S.admin, "GET", "/api/admin/analytics");
  assert.equal(a.status, 200); assert.ok(Number(a.data.kpi.total_donations) > 0); assert.ok(a.data.audit.length > 0);
});

test("T-A13 expiry sweep endpoint is admin only", async () => {
  assert.equal((await call(S.donor, "POST", "/api/admin/expire")).status, 403);
  assert.equal((await call(S.admin, "POST", "/api/admin/expire")).status, 200);
});

test("T-A14 ML prediction is non-negative (and 5xx-safe if service down)", async () => {
  const r = await call(S.donor, "POST", "/api/predictions", { foodCategory: "Bakery" });
  assert.ok([200, 503].includes(r.status));
  if (r.status === 200) assert.ok(r.data.predicted_surplus_kg >= 0);
});

test("T-A15 only admin can create a pickup agent; the new agent can log in; public register cannot make agents", async () => {
  const email = `agent${Date.now()}@example.com`;
  const body = { name: "New Agent", email, password: "abc12345", phone: "9876500099" };
  assert.equal((await call(S.donor, "POST", "/api/admin/agents", body)).status, 403);
  assert.equal((await call(S.admin, "POST", "/api/admin/agents", { ...body, password: "short" })).status, 400);
  assert.equal((await call(S.admin, "POST", "/api/admin/agents", body)).status, 201);
  assert.equal((await call(S.admin, "POST", "/api/admin/agents", body)).status, 409);
  const l = await login(email, "abc12345"); assert.equal(l.status, 200); assert.equal(l.body.role, "PICKUP_AGENT");
  assert.equal((await call("", "POST", "/api/auth/register", { role: "PICKUP_AGENT", name: "x", email: "y" + email, password: "abc12345", organization: "o", address: "a", city: "c" })).status, 400);
});
