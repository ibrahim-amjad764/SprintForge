import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs/config";

/*
Content-Security-Policy — REPORT-ONLY (Batch 4)

Enforcement is intentionally deferred until violations are verified
in dev/staging. Expected allowances:
- script-src 'unsafe-inline'/'unsafe-eval': Next.js App Router injects
  inline hydration bootstrap (__next_f) and dev tooling requires eval.
  A nonce-based policy is a future hardening step.
- style-src 'unsafe-inline': Tailwind/inline style attributes.
- img-src res.cloudinary.com: attachment/logo URLs are served from
  Cloudinary CDN.
- connect-src ws:/wss:: Socket.IO realtime connections.
- Paddle: checkout overlay iframe + Paddle.js CDN (cdn.paddle.com),
  sandbox checkout assets (sandbox-cdn.paddle.com), Retain analytics
  (public.profitwell.com script + *.profitwell.com beacons) loaded
  by Paddle.js. Verified against paddle.js v2 source: sandbox env
  pulls css/images from sandbox-cdn.paddle.com.
- Stripe: checkout redirects to Stripe-hosted pages (no js.stripe.com
  on this origin); webhook is server-to-server.
*/
const csp = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://cdn.paddle.com https://public.profitwell.com",
  "style-src 'self' 'unsafe-inline' https://cdn.paddle.com https://sandbox-cdn.paddle.com",
  "img-src 'self' data: blob: https://res.cloudinary.com",
  "font-src 'self' data:",
  "connect-src 'self' ws: wss: https://*.paddle.com https://*.profitwell.com https://api.stripe.com",
  "frame-src https://buy.paddle.com https://sandbox-buy.paddle.com https://js.stripe.com https://hooks.stripe.com",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
  images: {
    // Cloudinary serves all uploaded attachments/logos.
    remotePatterns: [
      {
        protocol: "https",
        hostname: "res.cloudinary.com",
      },
    ],
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          {
            key: "X-Frame-Options",
            value: "DENY",
          },
          {
            key: "X-Content-Type-Options",
            value: "nosniff",
          },
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=()",
          },
          {
            // HSTS — ignored by browsers over plain HTTP, enforced on HTTPS
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains; preload",
          },
          {
            // Report-Only: violations surface in the browser console
            // without blocking anything until compatibility is verified.
            key: "Content-Security-Policy-Report-Only",
            value: csp,
          },
        ],
      },
    ];
  },
};

export default withSentryConfig(nextConfig, {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  authToken: process.env.SENTRY_AUTH_TOKEN,
  silent: !process.env.CI,
});
