"use client";
import { useEffect, useState } from "react";
import { api, fmt } from "@/lib/client";
import Pill from "@/components/Pill";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Legend } from "recharts";

export default function AdminPage() {
  const [d, setD] = useState<any>(null); const [reqs, setReqs] = useState<any[]>([]); const [msg, setMsg] = useState("");
  const [agent, setAgent] = useState<Record<number, string>>({});
  const [agents, setAgents] = useState<any[]>([]);
  const [af, setAf] = useState({ name: "", email: "", phone: "", password: "" });
  async function load() {
    const a = await api("/api/admin/analytics"); if (a.ok) setD(a.data); else setMsg(a.data?.error || "Failed");
    setReqs((await api("/api/requests")).data || []);
    setAgents((await api("/api/admin/agents")).data || []);
  }
  async function addAgent(e: React.FormEvent) {
    e.preventDefault();
    const r = await api("/api/admin/agents", "POST", af);
    setMsg(r.ok ? "Pickup agent created." : "Error: " + r.data?.error);
    if (r.ok) { setAf({ name: "", email: "", phone: "", password: "" }); load(); }
  }
  useEffect(() => { load(); }, []);
  async function sweep() { const r = await api("/api/admin/expire", "POST"); setMsg(r.ok ? `Expiry sweep: ${r.data.expired} donation(s) expired.` : "Error"); load(); }
  async function assign(id: number) {
    const r = await api("/api/requests", "PATCH", { requestId: id, action: "ASSIGN", agentUserId: Number(agent[id]) });
    setMsg(r.ok ? "Pickup assigned." : "Error: " + r.data?.error); load();
  }
  if (!d) return <main className="container"><p>{msg || "Loading…"}</p></main>;
  const accepted = reqs.filter((r) => r.request_status === "ACCEPTED" && !r.pickup_id);
  return (
    <main className="container">
      <div className="between"><h1>Admin analytics</h1><button onClick={sweep}>Run expiry sweep</button></div>
      {msg && <p className={"notice" + (/^Error/.test(msg) ? " err" : "")}>{msg}</p>}
      <div className="grid">{Object.entries(d.kpi).map(([k, v]) => <div className="card" key={k}><p className="muted">{k.replaceAll("_", " ")}</p><h2>{String(v)}</h2></div>)}</div>

      <h2>Donations by category</h2>
      <div className="card" style={{ height: 280 }}><ResponsiveContainer><BarChart data={d.byCategory}>
        <XAxis dataKey="food_category" /><YAxis /><Tooltip /><Legend />
        <Bar dataKey="total_kg" name="Total kg" fill="#18794e" /><Bar dataKey="expired" name="Expired donations" fill="#c0392b" /></BarChart></ResponsiveContainer></div>

      <h2>Accepted requests awaiting a pickup agent</h2>
      {accepted.length === 0 ? <p className="muted">None.</p> :
        <table><thead><tr><th>Food</th><th>Donor → Recipient</th><th>Qty</th><th>Agent</th><th></th></tr></thead><tbody>
          {accepted.map((r) => <tr key={r.request_id}><td>{r.food_name}</td><td>{r.donor_name} → {r.recipient_name}</td><td>{r.requested_quantity} kg</td>
            <td><select value={agent[r.request_id] || ""} onChange={(e) => setAgent({ ...agent, [r.request_id]: e.target.value })}><option value="">Select agent</option>
              {d.agents.map((a: any) => <option key={a.user_id} value={a.user_id}>{a.name}</option>)}</select></td>
            <td><button disabled={!agent[r.request_id]} onClick={() => assign(r.request_id)}>Assign</button></td></tr>)}
        </tbody></table>}

      <h2>Pickup agents</h2>
      <div className="grid2">
        <form className="card" onSubmit={addAgent}>
          <h3>Add pickup agent</h3>
          <label>Name<input required value={af.name} onChange={(e) => setAf({ ...af, name: e.target.value })} /></label>
          <label>Email<input type="email" required value={af.email} onChange={(e) => setAf({ ...af, email: e.target.value })} /></label>
          <label>Phone<input value={af.phone} pattern="[0-9+() -]{7,20}" title="7-20 digits" onChange={(e) => setAf({ ...af, phone: e.target.value })} /></label>
          <label>Temporary password (8+ chars, letters and digits)<input type="password" required minLength={8} value={af.password} onChange={(e) => setAf({ ...af, password: e.target.value })} /></label>
          <button>Create agent</button>
        </form>
        <div><table><thead><tr><th>Agent</th><th>Email</th><th>Active</th><th>Delivered</th></tr></thead><tbody>
          {agents.map((a) => <tr key={a.user_id}><td>{a.name}</td><td>{a.email}</td><td>{a.active_pickups}</td><td>{a.delivered}</td></tr>)}</tbody></table></div>
      </div>

      <div className="grid2" style={{ marginTop: 24 }}>
        <div><h2>Top donors (SQL window function)</h2>
          <table><thead><tr><th>#</th><th>Donor</th><th>Rescued kg</th></tr></thead><tbody>{d.topDonors.map((t: any) => <tr key={t.organization_name}><td>{t.rank}</td><td>{t.organization_name}</td><td>{t.rescued_kg}</td></tr>)}</tbody></table></div>
        <div><h2>Status audit trail (trigger)</h2>
          <table><thead><tr><th>Donation</th><th>Change</th><th>When</th></tr></thead><tbody>{d.audit.map((a: any) => <tr key={a.audit_id}><td>#{a.donation_id}</td><td>{a.old_status} → {a.new_status}</td><td>{fmt(a.changed_at)}</td></tr>)}</tbody></table></div>
      </div>

      <h2>MongoDB aggregations</h2>
      {!d.mongo ? <p className="muted">MongoDB not reachable.</p> :
        <div className="grid2">
          <div><h3>Events by type</h3><table><thead><tr><th>Event</th><th>Count</th></tr></thead><tbody>{d.events.map((e: any) => <tr key={e._id}><td>{e._id}</td><td>{e.count}</td></tr>)}</tbody></table></div>
          <div><h3>Prediction error per donor</h3><table><thead><tr><th>Donor</th><th>Comparisons</th><th>MAE (kg)</th></tr></thead><tbody>{d.predictionError.map((e: any) => <tr key={e._id}><td>{e._id}</td><td>{e.predictions}</td><td>{Number(e.mae).toFixed(2)}</td></tr>)}</tbody></table></div>
        </div>}
    </main>
  );
}
