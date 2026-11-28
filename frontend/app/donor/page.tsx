"use client";
import { useEffect, useState } from "react";
import { api, fmt } from "@/lib/client";
import Pill from "@/components/Pill";

const CATS = ["Cooked Food", "Vegetables", "Bakery", "Dairy", "Packaged", "Fruits", "Other"];
const local = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);

export default function DonorPage() {
  const [mine, setMine] = useState<any[]>([]); const [reqs, setReqs] = useState<any[]>([]);
  const [msg, setMsg] = useState(""); const [pred, setPred] = useState<any>(null); const [hist, setHist] = useState<any>(null);
  const [predCat, setPredCat] = useState("Cooked Food");
  const [form, setForm] = useState({ foodName: "", foodCategory: "Cooked Food", description: "", quantity: "10",
    preparedAt: local(new Date()), expiryAt: local(new Date(Date.now() + 6 * 3600_000)) });

  async function load() {
    setMine((await api("/api/donations?mine=1")).data || []);
    setReqs((await api("/api/requests")).data || []);
    setHist((await api("/api/predictions")).data);
  }
  useEffect(() => { load(); }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setMsg("");
    const r = await api("/api/donations", "POST", { ...form, quantity: Number(form.quantity),
      preparedAt: new Date(form.preparedAt).toISOString(), expiryAt: new Date(form.expiryAt).toISOString() });
    setMsg(r.ok ? "Donation registered." : "Error: " + r.data?.error);
    if (r.ok) { setForm({ ...form, foodName: "", description: "" }); load(); }
  }
  async function predict() {
    const r = await api("/api/predictions", "POST", { foodCategory: predCat });
    if (r.ok) { setPred(r.data); load(); } else setMsg("Prediction error: " + r.data?.error);
  }
  async function act(id: number, action: string) {
    const r = await api("/api/requests", "PATCH", { requestId: id, action });
    setMsg(r.ok ? "Done." : "Error: " + r.data?.error); load();
  }
  async function withdraw(id: number) {
    if (!confirm("Withdraw this donation?")) return;
    const r = await api("/api/donations?id=" + id, "DELETE");
    setMsg(r.ok ? "Donation " + r.data.result.toLowerCase() + "." : "Error: " + r.data?.error); load();
  }
  async function edit(x: any) {
    const q = prompt("New quantity (kg):", x.quantity); if (!q) return;
    const r = await api("/api/donations", "PATCH", { donationId: x.donation_id, quantity: Number(q) });
    setMsg(r.ok ? "Updated." : "Error: " + r.data?.error); load();
  }
  const incoming = reqs.filter((r) => r.request_status === "PENDING");
  return (
    <main className="container">
      <h1>Donor dashboard</h1>
      {msg && <p className={"notice" + (/^Error/.test(msg) ? " err" : "")}>{msg}</p>}
      <div className="grid2">
        <div className="card">
          <h2>Surplus forecast</h2>
          <p className="muted">Random Forest estimate from your donation history (an estimate, not a confirmed donation).</p>
          <label>Food category<select value={predCat} onChange={(e) => setPredCat(e.target.value)}>{["Cooked Food", "Vegetables", "Bakery", "Dairy"].map((c) => <option key={c}>{c}</option>)}</select></label>
          <button onClick={predict}>Generate prediction</button>
          {pred && <p className="big">≈ {pred.predicted_surplus_kg} kg <span className="muted">({pred.model_name} v{pred.model_version}{pred.is_demo_data_model ? ", trained on synthetic demo data" : ""})</span></p>}
          {hist?.accuracy && <p className="muted">Past accuracy: MAE {hist.accuracy.mae.toFixed(1)} kg over {hist.accuracy.n} comparisons (MongoDB).</p>}
          {hist?.recent?.length > 0 && <p className="muted">Last prediction: {hist.recent[0].predicted_surplus_kg} kg ({fmt(hist.recent[0].created_at)})</p>}
        </div>
        <form className="card" onSubmit={submit}>
          <h2>Register donation</h2>
          <label>Food name<input required value={form.foodName} onChange={(e) => setForm({ ...form, foodName: e.target.value })} /></label>
          <label>Category<select value={form.foodCategory} onChange={(e) => setForm({ ...form, foodCategory: e.target.value })}>{CATS.map((c) => <option key={c}>{c}</option>)}</select></label>
          <label>Description (searchable)<input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></label>
          <label>Quantity (kg)<input type="number" step="0.1" min="0.1" required value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} /></label>
          <label>Prepared at<input type="datetime-local" required value={form.preparedAt} onChange={(e) => setForm({ ...form, preparedAt: e.target.value })} /></label>
          <label>Safe until (expiry)<input type="datetime-local" required value={form.expiryAt} onChange={(e) => setForm({ ...form, expiryAt: e.target.value })} /></label>
          <button>Submit donation</button>
        </form>
      </div>

      <h2>Incoming requests</h2>
      {incoming.length === 0 ? <p className="muted">No pending requests.</p> :
        <table><thead><tr><th>Food</th><th>Recipient</th><th>Qty (kg)</th><th>Priority</th><th></th></tr></thead><tbody>
          {incoming.map((r) => <tr key={r.request_id}><td>{r.food_name}</td><td>{r.recipient_name}</td><td>{r.requested_quantity}</td><td><Pill v={r.priority} /></td>
            <td><button onClick={() => act(r.request_id, "ACCEPT")}>Accept</button> <button className="danger" onClick={() => act(r.request_id, "REJECT")}>Reject</button></td></tr>)}
        </tbody></table>}

      <h2>My donations</h2>
      <table><thead><tr><th>Food</th><th>Category</th><th>Qty</th><th>Remaining</th><th>Expires</th><th>Status</th><th></th></tr></thead><tbody>
        {mine.map((x) => <tr key={x.donation_id}><td>{x.food_name}</td><td>{x.food_category}</td><td>{x.quantity} {x.unit}</td><td>{x.remaining_kg}</td><td>{fmt(x.expiry_at)}</td><td><Pill v={x.status} /></td>
          <td>{["AVAILABLE", "RESERVED"].includes(x.status) && <><button className="ghost-dark" onClick={() => edit(x)}>Edit</button> <button className="danger" onClick={() => withdraw(x.donation_id)}>Withdraw</button></>}</td></tr>)}
      </tbody></table>
    </main>
  );
}
