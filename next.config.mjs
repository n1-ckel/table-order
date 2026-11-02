// Basic browser protections on every page. (No strict Content-Security-Policy on purpose:
// Next.js, Firebase and Google's sign-in scripts need inline code, so a strict one would break them.)
const securityHeaders = [
  { key: 'X-Frame-Options', value: 'DENY' }, // nobody can embed our pages in another site
  { key: 'Content-Security-Policy', value: "frame-ancestors 'none'" },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Inlined at build time (empty when unset) so the App Check code is left out of the bundle unless a key is set.
  env: { NEXT_PUBLIC_APPCHECK_SITE_KEY: process.env.NEXT_PUBLIC_APPCHECK_SITE_KEY || '' },
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },
};
export default nextConfig;
