import { NextRequest, NextResponse } from "next/server";
import { verifyToken } from "./lib/auth";

// - Defines the expected shape of the decoded JWT payload
interface TokenPayload {
  userId: string;
  role?: string;
}

// - Protected routes configuration
const PROTECTED_PATHS = ["/dashboard", "/workspace", "/tasks", "/profile", "/analytics"];
const ADMIN_PATHS = ["/dashboard/admin"];

const LOGIN_URL = "/login";
const UNAUTHORIZED_URL = "/unauthorized";

// - Proxy runs on Edge Runtime (Next.js 16 renamed middleware -> proxy)
// - Handles JWT authentication and role-based access control
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const token = request.cookies.get("token")?.value;

  // Server-generated correlation ID. Always overwritten — a
  // client-supplied x-request-id is never trusted.
  const requestId = crypto.randomUUID();

  // - Check if current route requires authentication
  const isProtectedRoute = PROTECTED_PATHS.some((path) =>
    pathname.startsWith(path)
  );

  if (!isProtectedRoute) {
    const requestHeaders = new Headers(request.headers);
    requestHeaders.set("x-request-id", requestId);

    const response = NextResponse.next({
      request: { headers: requestHeaders },
    });

    // - Prevent private routes from being indexed
    response.headers.set("X-Robots-Tag", "noindex");
    response.headers.set("x-request-id", requestId);

    return response;
  }

  // - Redirect users without token to login
  if (!token) {
    return handleRedirect(request, LOGIN_URL, "Missing token");
  }

  // - Verify JWT token and extract user information
  const user = (await verifyToken(token)) as TokenPayload | null;

  if (!user) {
    return handleRedirect(request, LOGIN_URL, "Invalid token");
  }

  // - Restrict admin routes to ADMIN users only
  const isAdminRoute = ADMIN_PATHS.some((path) =>
    pathname.startsWith(path)
  );

  if (isAdminRoute && user.role !== "ADMIN") {
    return handleRedirect(
      request,
      UNAUTHORIZED_URL,
      "Insufficient permissions"
    );
  }

  // - Pass the correlation ID downstream; API routes read it via
  //   getRequestId() (lib/request-context.ts). No identity headers are
  //   forwarded — page guards and API guards re-verify the session
  //   against the database themselves.
  const requestHeaders = new Headers(request.headers);

  requestHeaders.set("x-request-id", requestId);

  const response = NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });

  // - Prevent authenticated pages from search indexing
  response.headers.set("X-Robots-Tag", "noindex");
  response.headers.set("x-request-id", requestId);

  return response;
}

// - Handles secure redirects with callback URL support
function handleRedirect(
  request: NextRequest,
  destination: string,
  reason: string
) {
  const url = request.nextUrl.clone();

  url.pathname = destination;

  url.searchParams.set(
    "callbackUrl",
    request.nextUrl.pathname
  );

  console.warn(
    `[Auth] ${reason} | Path: ${request.nextUrl.pathname}`
  );

  return NextResponse.redirect(url);
}

// - Runs middleware only on protected application routes
export const config = {
  matcher: [
    "/dashboard/:path*",
    "/workspace/:path*",
    "/tasks/:path*",
    "/profile/:path*",
    "/analytics/:path*",
    "/settings/:path*",
    "/api/:path*",
  ],
};