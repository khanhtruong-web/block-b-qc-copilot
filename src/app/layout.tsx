import type { Metadata, Viewport } from 'next';
import { COPYRIGHT, OWNER } from '@/lib/about';
import './globals.css';

export const metadata: Metadata = {
  title: 'Block B Piping QC – P02-A, P05-A',
  description: 'Kiểm line check P02-A và reinstatement P05-A bằng cách bấm trên bản vẽ ISO.',
  applicationName: 'Block B Piping QC',
  authors: [{ name: OWNER }],
  creator: OWNER,
  publisher: OWNER,
  other: { copyright: COPYRIGHT },
  robots: { index: false, follow: false },
  icons: {
    icon: [
      { url: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { url: '/icon.svg', type: 'image/svg+xml' },
    ],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'Block B QC',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  viewportFit: 'cover',
  themeColor: '#0F172A',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi" className="h-full">
      <head>
        <link rel="manifest" href="/manifest.json" />
      </head>
      <body className="min-h-full bg-slate-100 text-slate-950 antialiased">
        {children}
      </body>
    </html>
  );
}
