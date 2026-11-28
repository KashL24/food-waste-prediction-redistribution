import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
export async function GET() {
  const s = await getSession();
  return NextResponse.json(s ? { userId: s.userId, role: s.role, name: s.name } : null);
}
