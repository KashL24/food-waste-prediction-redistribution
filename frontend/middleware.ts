import { NextRequest, NextResponse } from "next/server";
import { jwtVerify } from "jose";

const AREA: Record<string, string> = {
  "/donor": "DONOR", "/recipient": "RECIPIENT", "/agent": "PICKUP_AGENT", "/admin": "ADMIN",
};

export async function middleware(req: NextRequest) {
  const area = Object.keys(AREA).find((p) => req.nextUrl.pathname === p || req.nextUrl.pathname.startsWith(p + "/"));
  if (!area) return NextResponse.next();
  const login = new URL("/login", req.url);
  const token = req.cookies.get("fr_session")?.value;
  if (!token || !process.env.JWT_SECRET) return NextResponse.redirect(login);
  try {
    const { payload } = await jwtVerify(token, new TextEncoder().encode(process.env.JWT_SECRET));
    if (payload.role !== AREA[area]) return NextResponse.redirect(new URL("/", req.url));
    return NextResponse.next();
  } catch { return NextResponse.redirect(login); }
}
export const config = { matcher: ["/donor/:path*", "/recipient/:path*", "/agent/:path*", "/admin/:path*"] };
