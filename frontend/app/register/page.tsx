"use client";
import { useState } from "react";
import { api } from "@/lib/client";

export default function Register() {
  const [f, setF] = useState({ role: "DONOR", name: "", email: "", password: "", phone: "", organization: "", orgType: "RESTAURANT", address: "", city: "" });
  const [msg, setMsg] = useState(""); const [err, setErr] = useState("");
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  const types = f.role === "DONOR" ? ["RESTAURANT", "HOSTEL", "SUPERMARKET", "CATERER", "HOUSEHOLD", "OTHER"]
                                   : ["SHELTER", "NGO", "ORPHANAGE", "OLD_AGE_HOME", "COMMUNITY_KITCHEN", "OTHER"];
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr(""); setMsg("");
    const r = await api("/api/auth/register", "POST", f);
    if (r.ok) { setMsg("Account created. You can log in now."); setTimeout(() => (window.location.href = "/login"), 1200); }
    else setErr(r.data?.error || "Registration failed");
  }
  return (
    <main className="container narrow">
      <h1>Register</h1>
      <form className="card" onSubmit={submit}>
        <label>I am a<select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value, orgType: e.target.value === "DONOR" ? "RESTAURANT" : "SHELTER" })}>
          <option value="DONOR">Donor (restaurant, hostel, store…)</option><option value="RECIPIENT">Recipient (shelter, NGO…)</option></select></label>
        <label>Your name<input required value={f.name} onChange={set("name")} /></label>
        <label>Email<input type="email" required value={f.email} onChange={set("email")} /></label>
        <label>Password (8+ chars, letters and digits)<input type="password" required minLength={8} value={f.password} onChange={set("password")} /></label>
        <label>Phone<input value={f.phone} onChange={set("phone")} pattern="[0-9+() -]{7,20}" title="7-20 digits" /></label>
        <label>Organisation<input required value={f.organization} onChange={set("organization")} /></label>
        <label>Organisation type<select value={f.orgType} onChange={set("orgType")}>{types.map((t) => <option key={t}>{t}</option>)}</select></label>
        <label>Address<input required value={f.address} onChange={set("address")} /></label>
        <label>City<input required value={f.city} onChange={set("city")} /></label>
        {err && <p className="error">{err}</p>}{msg && <p className="ok">{msg}</p>}
        <button>Create account</button>
      </form>
    </main>
  );
}
