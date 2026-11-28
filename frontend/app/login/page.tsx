"use client";
import { useState } from "react";
import { api } from "@/lib/client";

export default function Login() {
  const [email, setEmail] = useState(""); const [password, setPassword] = useState(""); const [err, setErr] = useState("");
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr("");
    const r = await api("/api/auth/login", "POST", { email, password });
    if (r.ok) window.location.href = r.data.redirect; else setErr(r.data?.error || "Login failed");
  }
  return (
    <main className="container narrow">
      <h1>Log in</h1>
      <form className="card" onSubmit={submit}>
        <label>Email<input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <label>Password<input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} /></label>
        {err && <p className="error">{err}</p>}
        <button>Log in</button>
        <p className="muted">No account? <a className="link" href="/register">Register</a></p>
      </form>
    </main>
  );
}
