import { REDIRECTS } from './src/lib/redirects';
import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Acepta META_PIXEL_ID (sin prefijo) como alternativa: se incrusta en el navegador al compilar.
  env: {
    NEXT_PUBLIC_META_PIXEL_ID: (process.env.NEXT_PUBLIC_META_PIXEL_ID || process.env.META_PIXEL_ID || '').trim(),
  },
  devIndicators: false,
  poweredByHeader: false,
  experimental: {
    optimizePackageImports: [
      'lucide-react',
      'framer-motion',
      '@supabase/supabase-js',
    ],
  },
  // La web no usa el optimizador de imágenes: sin dominios remotos permitidos (evita que se use como proxy)
  images: {
    remotePatterns: [],
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  reactStrictMode: false,
  productionBrowserSourceMaps: false,
  output: 'standalone',
  // Las plantillas en blanco de la solicitud de inscripción, para la función que genera el PDF
  outputFileTracingIncludes: { '/api/students/form': ['./assets/inscripcion/*.pdf'] },
  ...(process.env.NODE_ENV === 'production' && {
    compiler: {
      removeConsole: {
        exclude: ['error'],
      },
    },
  }),
  // 301 desde las URLs antiguas de idesie.com (ver src/lib/redirects.ts). El único panel es el CRM (/portal).
  async redirects() {
    return [
      // La versión del dominio (con o sin www) se decide en Vercel → Domains, no aquí: una regla duplicada provoca bucles de redirección
      ...REDIRECTS.map((r) => ({ ...r, permanent: true })),
      // «Proceso» se unió al tablero de Leads
      { source: '/portal/timeline', destination: '/portal/leads', permanent: false },
    ];
  },
  async headers() {
    const securityHeaders = [
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'X-Frame-Options', value: 'DENY' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
      { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
      { key: 'X-DNS-Prefetch-Control', value: 'on' },
      { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
      { key: 'Cross-Origin-Resource-Policy', value: 'same-site' },
      { key: 'X-Permitted-Cross-Domain-Policies', value: 'none' },
      // Next.js inline scripts require 'unsafe-inline'; this still blocks external script injection.
      // connect-src must allow the Supabase project directly: the browser client (src/lib/supabase.ts)
      // is initialized with NEXT_PUBLIC_SUPABASE_URL and calls it cross-origin (auth, REST, storage,
      // realtime) — without this, every supabase-js call (signUp, signInWithPassword, etc.) is silently
      // blocked by the browser itself and surfaces as a generic "Failed to fetch".
      {
        key: 'Content-Security-Policy',
        value: [
          "default-src 'self'",
          // 'unsafe-eval' solo en desarrollo: React Refresh lo necesita y sin él la web no hidrata (se queda en blanco)
          `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === 'production' ? '' : " 'unsafe-eval'"} https://connect.facebook.net https://www.googletagmanager.com https://www.clarity.ms https://scripts.clarity.ms`,
          "style-src 'self' 'unsafe-inline'",
          "img-src 'self' data: blob: https:",
          "font-src 'self' data:",
          "media-src 'self' https://pub-e87160a916994231bb484c99e8e7ef01.r2.dev",
          // Google Analytics 4: el script sale de googletagmanager y las mediciones van a *.google-analytics.com
          // Microsoft Clarity: el script sale de www.clarity.ms / scripts.clarity.ms y las grabaciones se envían a *.clarity.ms
          "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://www.facebook.com https://connect.facebook.net https://www.googletagmanager.com https://*.google-analytics.com https://*.analytics.google.com https://*.clarity.ms https://c.bing.com",
          "frame-src 'self' https://calendly.com",
          "object-src 'none'",
          "base-uri 'self'",
          "form-action 'self'",
          "frame-ancestors 'none'",
          "upgrade-insecure-requests",
        ].join('; '),
      },
    ];

    return [
      {
        source: '/(.*)',
        headers: securityHeaders,
      }
    ];
  },
};

export default nextConfig;
