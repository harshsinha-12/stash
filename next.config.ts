import type { NextConfig } from "next";

import { getPublicEnv } from "./src/lib/env/public";

/**
 * Baseline security headers for every route. A full script/style CSP needs
 * nonces and lands in a later stage; until then we lock down framing, MIME
 * sniffing, referrers and powerful browser features.
 *
 * Reading the env here also validates it, so a malformed or half-set
 * Supabase variable fails `next dev` / `next build` with its name.
 */
const supabase = getPublicEnv().supabase;

/**
 * Forms post to this site. Without JavaScript, the Google/GitHub sign-in
 * form redirects through Supabase Auth to the provider, and browsers apply
 * `form-action` to that redirect chain, so those origins are allowed too.
 */
const formActionSources = [
  "'self'",
  supabase && new URL(supabase.url).origin,
  "https://accounts.google.com",
  "https://github.com",
]
  .filter(Boolean)
  .join(" ");

const securityHeaders = [
  {
    key: "Content-Security-Policy",
    value: `frame-ancestors 'none'; base-uri 'self'; form-action ${formActionSources}; object-src 'none'`,
  },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=()",
  },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  // The idle dev badge covers the sidebar footer (bottom-left) or the mobile tab bar
  // (bottom-right). Errors still show their badge.
  devIndicators: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  async redirects() {
    return [{ source: "/", destination: "/dashboard", permanent: false }];
  },
};

export default nextConfig;
