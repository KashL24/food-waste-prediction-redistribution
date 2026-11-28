export async function api<T = any>(url: string, method = "GET", body?: unknown): Promise<{ ok: boolean; data: T }> {
  const r = await fetch(url, {
    method, headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined, cache: "no-store",
  });
  let data: any = null;
  try { data = await r.json(); } catch {}
  return { ok: r.ok, data };
}
export const fmt = (d: string) => new Date(d).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
