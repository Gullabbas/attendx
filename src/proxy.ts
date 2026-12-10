import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { getSupabasePublicConfig } from "@/lib/supabase/config";

const DEFAULT_IDLE_MINUTES = 60;
const IDLE_COOKIE = "ax_last_active";

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const { url, anonKey, isConfigured } = getSupabasePublicConfig();

  // Allow public assets, health check, manifest, and auth API endpoints without redirect loops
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

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const isPublicPage = pathname === "/login";
  const isApiRoute = pathname.startsWith("/api/");

  if (!user) {
    if (isApiRoute) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!isPublicPage) {
      const loginUrl = new URL("/login", request.url);
      return NextResponse.redirect(loginUrl);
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

  // Fetch profile for role & forced password check
  const { data: profile } = await supabase
    .from("profiles")
    .select("role, status, must_change_password")
    .eq("id", user.id)
    .single();

  if (!profile || profile.status !== "active") {
    await supabase.auth.signOut();
    if (isApiRoute) {
      return NextResponse.json({ error: "Account is inactive." }, { status: 403 });
    }
    return NextResponse.redirect(new URL("/login?error=account_inactive", request.url));
  }

  const isAdmin = profile.role === "super_admin" || profile.role === "company_admin";

  // Force password change on first login
  if (profile.must_change_password) {
    if (pathname !== "/change-password" && !isApiRoute) {
      return NextResponse.redirect(new URL("/change-password", request.url));
    }
    return response;
  }

  // Redirect already authenticated users away from /login or /
  if (pathname === "/login" || pathname === "/") {
    return NextResponse.redirect(new URL(isAdmin ? "/admin" : "/employee", request.url));
  }

  // Enforce strict role separation on routes and APIs
  if (pathname.startsWith("/admin") && !isAdmin) {
    return NextResponse.redirect(new URL("/employee", request.url));
  }
  if (pathname.startsWith("/api/admin") && !isAdmin) {
    return NextResponse.json({ error: "Forbidden: Admin access required." }, { status: 403 });
  }
  if (pathname.startsWith("/employee") && isAdmin) {
    return NextResponse.redirect(new URL("/admin", request.url));
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
