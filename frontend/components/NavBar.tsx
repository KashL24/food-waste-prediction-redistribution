"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/client";

const HOME: Record<string, string> = { DONOR: "/donor", RECIPIENT: "/recipient", PICKUP_AGENT: "/agent", ADMIN: "/admin" };

export default function NavBar() {
  const [me, setMe] = useState<{ name: string; role: string } | null | undefined>(undefined);
  useEffect(() => { api("/api/auth/me").then((r) => setMe(r.data)); }, []);
  async function logout() { await api("/api/auth/logout", "POST"); window.location.href = "/login"; }
  return (
    <header>
      <a href="/"><strong>🌿 FoodRescue</strong></a>
      <nav>
        {me ? (<>
          <a href={HOME[me.role]}>{me.role.replace("_", " ")} dashboard</a>
          <span className="muted-light">{me.name}</span>
          <button className="ghost" onClick={logout}>Log out</button>
        </>) : me === null ? (<><a href="/login">Log in</a><a href="/register">Register</a></>) : null}
      </nav>
    </header>
  );
}
