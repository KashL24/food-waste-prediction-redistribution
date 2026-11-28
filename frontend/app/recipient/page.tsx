"use client";
import { useEffect, useState } from "react";
import { api, fmt } from "@/lib/client";
import Pill from "@/components/Pill";

export default function RecipientPage() {
  const [items, setItems] = useState<any[]>([]); const [reqs, setReqs] = useState<any[]>([]); const [msg, setMsg] = useState("");
  const [q, setQ] = useState(""); const [cat, setCat] = useState(""); const [urg, setUrg] = useState("");

  async function load() {
    const p = new URLSearchParams(); if (q) p.set("q", q); if (cat) p.set("category", cat); if (urg) p.set("urgency", urg);
    setItems((await api("/api/donations?" + p)).data || []);
    setReqs((await api("/api/requests")).data || []);
  }
  useEffect(() => { load(); }, []);

  async function request(x: any) {
    const qty = prompt(`Quantity to request (kg, max ${x.remaining_kg}):`, "1"); if (!qty) return;
    const r = await api("/api/requests", "POST", { donationId: x.donation_id, requestedQuantity: Number(qty) });
    setMsg(r.ok ? "Request submitted." : "Error: " + r.data?.error); load();
  }
  async function cancel(id: number) {
    const r = await api("/api/requests", "PATCH", { requestId: id, action: "CANCEL" });
    setMsg(r.ok ? "Request cancelled." : "Error: " + r.data?.error); load();
  }
  return (
    <main className="container">
      <h1>Recipient portal</h1>
      <p className="muted">Browse unexpired donations (most urgent first) and request only what you can use.</p>
      {msg && <p className={"notice" + (/^Error/.test(msg) ? " err" : "")}>{msg}</p>}
      <form className="card row" onSubmit={(e) => { e.preventDefault(); load(); }}>
        <input placeholder="Search food (e.g. rice, bread)…" value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={cat} onChange={(e) => setCat(e.target.value)}><option value="">All categories</option>
          {["Cooked Food", "Vegetables", "Bakery", "Dairy", "Packaged", "Fruits", "Other"].map((c) => <option key={c}>{c}</option>)}</select>
        <select value={urg} onChange={(e) => setUrg(e.target.value)}><option value="">Any urgency</option>
          {["CRITICAL", "HIGH", "MEDIUM", "LOW"].map((c) => <option key={c}>{c}</option>)}</select>
        <button>Search</button>
      </form>
      <div className="grid" style={{ marginTop: 16 }}>
        {items.map((x) => (
          <div className="card" key={x.donation_id}>
            <div className="between"><h3>{x.food_name}</h3><Pill v={x.urgency} /></div>
            <p className="muted">{x.donor_name}{x.city ? " · " + x.city : ""} · {x.food_category}</p>
            {x.description && <p>{x.description}</p>}
            <p><b>{x.remaining_kg}</b> of {x.quantity} {x.unit} left</p>
            <p className="muted">Expires {fmt(x.expiry_at)}</p>
            <button onClick={() => request(x)}>Request food</button>
          </div>))}
        {items.length === 0 && <p className="muted">No matching food right now.</p>}
      </div>
      <h2>My requests</h2>
      <table><thead><tr><th>Food</th><th>Donor</th><th>Qty</th><th>Status</th><th>Pickup</th><th></th></tr></thead><tbody>
        {reqs.map((r) => <tr key={r.request_id}><td>{r.food_name}</td><td>{r.donor_name}</td><td>{r.requested_quantity} kg</td>
          <td><Pill v={r.request_status} /></td><td>{r.pickup_status ? <Pill v={r.pickup_status} /> : "—"}</td>
          <td>{["PENDING", "ACCEPTED"].includes(r.request_status) && !r.pickup_id && <button className="danger" onClick={() => cancel(r.request_id)}>Cancel</button>}</td></tr>)}
      </tbody></table>
    </main>
  );
}
