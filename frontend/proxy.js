import { NextResponse } from "next/server";

const SESSION_COOKIE = "wk_session";
// Public pages a signed-in user skips: the landing, login and forgot-password pages.
const PUBLIC_PAGES = ["/", "/login", "/forgot-password"];

// Pages that need a session (the change-password page is for a signed-in user).
function needsSession(pathname) {
  return pathname.startsWith("/dashboard") || pathname === "/change-password";
}

export function proxy(request) {
  const hasSession = request.cookies.has(SESSION_COOKIE);
  const { pathname } = request.nextUrl;

  if (needsSession(pathname) && !hasSession) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  if (PUBLIC_PAGES.includes(pathname) && hasSession) {
    return NextResponse.redirect(new URL("/dashboard", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/", "/login", "/forgot-password", "/change-password", "/dashboard/:path*"],
};
