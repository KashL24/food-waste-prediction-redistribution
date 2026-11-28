"use client";
import { useEffect, useState } from "react";
import { api, fmt } from "@/lib/client";
import Pill from "@/components/Pill";

export default function AgentPage() {
  const [rows, setRows] = useState<any[]>([]); const [msg, setMsg] = useState("");
  async function load() { setRows((await api("/api/pickups")).data || []); }
  useEffect(() => { load(); }, []);
  async function move(id: number, status: string) {
    const r = await api("/api/pickups", "PATCH", { pickupId: id, status });
    setMsg(r.ok ? "Updated." : "Error: " + r.data?.error); load();
  }
  return (
    <main className="container">
      <h1>Pickup agent</h1>
      {msg && <p className={"notice" + (/^Error/.test(msg) ? " err" : "")}>{msg}</p>}
      <table><thead><tr><th>Food</th><th>From</th><th>To</th><th>Qty</th><th>Expires</th><th>Status</th><th></th></tr></thead><tbody>
        {rows.map((p) => <tr key={p.pickup_id}><td>{p.food_name}</td><td>{p.donor_name}</td><td>{p.recipient_name}</td><td>{p.requested_quantity} kg</td><td>{fmt(p.expiry_at)}</td><td><Pill v={p.status} /></td>
          <td>{p.status === "ASSIGNED" && <button onClick={() => move(p.pickup_id, "PICKED_UP")}>Mark picked up</button>}
              {p.status === "PICKED_UP" && <button onClick={() => move(p.pickup_id, "DELIVERED")}>Mark delivered</button>}
              {["ASSIGNED", "PICKED_UP"].includes(p.status) && <> <button className="danger" onClick={() => move(p.pickup_id, "FAILED")}>Failed</button></>}</td></tr>)}
      </tbody></table>
      {rows.length === 0 && <p className="muted">No pickups assigned to you.</p>}
    </main>
  );
}
