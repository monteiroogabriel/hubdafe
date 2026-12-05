import type { NextConfig } from "next";
const config: NextConfig = {
  poweredByHeader: false,
  images: { unoptimized: true },
  // Keep the prefetched tabs briefly in this browser's router memory.
  // Dynamic pages not explicitly prefetched still load fresh data on navigation.
  experimental: { staleTimes: { static: 30 } },
  async headers() {
    return [{ source: "/(.*)", headers: [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
      { key: "Content-Security-Policy", value: `default-src 'self'; script-src 'self' 'unsafe-inline' ${process.env.NODE_ENV === 'development' ? "'unsafe-eval'" : ''} https://challenges.cloudflare.com https://www.mercadopago.com https://http2.mlstatic.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://*.mercadopago.com https://*.mercadolibre.com https://*.mlstatic.com; connect-src 'self' https://*.supabase.co https://challenges.cloudflare.com https://*.mercadopago.com https://*.mercadolibre.com https://*.mlstatic.com; frame-src https://challenges.cloudflare.com https://*.mercadopago.com https://*.mercadolibre.com https://*.mlstatic.com; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'` },
    ] }];
  },
};
export default config;
