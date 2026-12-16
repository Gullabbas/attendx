import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { getSupabasePublicConfig } from "@/lib/supabase/config";
import { canAccessAdminPath, isPortalRole } from "@/lib/auth/roles";
import type { UserRole } from "@/types/database";

const DEFAULT_IDLE_MINUTES = 60;
const IDLE_COOKIE = "ax_last_active";

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const { url, anonKey, isConfigured } = getSupabasePublicConfig();

  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/icons") ||
    pathname === "/sw.js" ||
    pathname === "/manifest.webmanifest" ||
    pathname === "/offline.html" ||
    pathname === "/api/health" ||
    pathname.startsWith("/api/auth/")
  ) {
    return NextResponse.next();
  }

  if (!isConfigured) {
    if (pathname === "/login" || pathname === "/") {
      return NextResponse.next();
    }
    return NextResponse.redirect(new URL("/login", request.url));
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options)
        );
      },
    },
  });

  // Fast local JWT verification via getClaims() avoids an extra Auth HTTP round-trip on every click
  let userId: string | null = null;
  try {
    const { data: claimsData } = await supabase.auth.getClaims();
    userId = (claimsData?.claims?.sub as string | undefined) || null;
  } catch {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    userId = user?.id || null;
  }

  const isPublicPage = pathname === "/login" || pathname === "/";
  const isApiRoute = pathname.startsWith("/api/");

  if (!userId) {
    if (isApiRoute) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!isPublicPage) {
      return NextResponse.redirect(new URL("/login", request.url));
    }
    return response;
  }

  // Server-side inactivity timeout check
  const lastActiveRaw = request.cookies.get(IDLE_COOKIE)?.value;
  const nowMs = Date.now();
  if (lastActiveRaw) {
    const lastActiveMs = Number(lastActiveRaw);
    if (Number.isFinite(lastActiveMs) && nowMs - lastActiveMs > DEFAULT_IDLE_MINUTES * 60 * 1000) {
      await supabase.auth.signOut();
      const timeoutRes = isApiRoute
        ? NextResponse.json({ error: "Session expired due to inactivity." }, { status: 401 })
        : NextResponse.redirect(new URL("/login?reason=timeout", request.url));
      timeoutRes.cookies.delete(IDLE_COOKIE);
      return timeoutRes;
    }
  }

  response.cookies.set(IDLE_COOKIE, String(nowMs), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
  });

  // API routes enforce their own role/status checks in handlers; skip duplicate profile query here for speed
  if (isApiRoute) {
    return response;
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, status, must_change_password")
    .eq("id", userId)
    .single();

  if (!profile || profile.status !== "active") {
    await supabase.auth.signOut();
    return NextResponse.redirect(new URL("/login?error=account_inactive", request.url));
  }

  const role = profile.role as UserRole;
  const portalUser = isPortalRole(role);

  if (profile.must_change_password) {
    // Allow staying on /admin or /employee so AppShell displays the blocking FirstLoginPasswordModal popup
    if (pathname === "/login" || pathname === "/") {
      return NextResponse.redirect(new URL(portalUser ? "/admin" : "/employee", request.url));
    }
    return response;
  }

  if (pathname === "/change-password") {
    return NextResponse.redirect(new URL(portalUser ? "/admin" : "/employee", request.url));
  }

  if (pathname === "/login" || pathname === "/") {
    return NextResponse.redirect(new URL(portalUser ? "/admin" : "/employee", request.url));
  }

  if (pathname.startsWith("/admin")) {
    if (!portalUser) {
      return NextResponse.redirect(new URL("/employee", request.url));
    }
    if (!canAccessAdminPath(role, pathname)) {
      return NextResponse.redirect(new URL("/admin", request.url));
    }
  }

  if (pathname.startsWith("/employee") && portalUser) {
    return NextResponse.redirect(new URL("/admin", request.url));
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
