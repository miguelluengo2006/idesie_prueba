import type { Metadata, Viewport } from 'next';
import './globals.css';
import { AuthProvider } from '@/components/AuthContext';
import { Suspense } from 'react';
import CookieConsent from '@/components/CookieConsent';
import MetaPixel from '@/components/MetaPixel';
import GoogleAnalytics from '@/components/GoogleAnalytics';
import Clarity from '@/components/Clarity';
import AttributionCapture from '@/components/AttributionCapture';
import WebAnalytics from '@/components/WebAnalytics';
import JsonLd from '@/components/JsonLd';
import { OG_IMAGES, SITE_URL, organizationJsonLd, websiteJsonLd } from '@/lib/seo';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  applicationName: 'IDESIE',
  alternates: { canonical: '/' },
  openGraph: { type: 'website', siteName: 'IDESIE Business & Technology School', locale: 'es_ES', images: OG_IMAGES },
  twitter: { card: 'summary_large_image', images: ['/og-idesie.png'] },
  robots: { index: true, follow: true, googleBot: { index: true, follow: true, 'max-image-preview': 'large', 'max-snippet': -1, 'max-video-preview': -1 } },
  title: { default: 'IDESIE Business & Tech School', template: '%s | IDESIE' },
  description: 'Escuela de formación BIM: microcredenciales, Máster BIM y certificación de perfiles profesionales con AECOMI.',
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: 'any' },
      { url: '/favicon-16x16.png', sizes: '16x16', type: 'image/png' },
      { url: '/favicon-32x32.png', sizes: '32x32', type: 'image/png' },
    ],
    shortcut: '/favicon.ico',
    apple: [
      { url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
    ],
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#ffffff' },
    { media: '(prefers-color-scheme: dark)', color: '#0a0a0a' },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang='es' suppressHydrationWarning>
      <head>
        <style dangerouslySetInnerHTML={{__html: `
          html, body {
            background-color: light-dark(#ffffff, #0a0a0a);
            color-scheme: light dark;
            margin: 0;
            padding: 0;
          }
        `}} />
      </head>
      <body className='antialiased'>
        <JsonLd data={[organizationJsonLd(), websiteJsonLd()]} />
        <AuthProvider>
          <Suspense fallback={null}>
            {children}
          </Suspense>
        </AuthProvider>
        <CookieConsent />
        <MetaPixel />
        <GoogleAnalytics />
        <Clarity />
        <AttributionCapture />
        <WebAnalytics />
      </body>
    </html>
  );
}
