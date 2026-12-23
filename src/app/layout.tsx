import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Block B Piping QC Copilot (P02-A & P05-A)',
  description:
    'Mobile PWA hỗ trợ QC Piping Inspector kiểm tra Line Check P02-A, Re-Instatement P05-A, Bolt Torque, Pipe Supports, OPS Findings & GRE A12 Fire Protection cho dự án Vietnam Block B CPP Topside.',
  manifest: '/manifest.json',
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
  maximumScale: 5,
  userScalable: true,
  themeColor: '#0F172A',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi" className="h-full">
      <body className="min-h-full bg-[#F1F5F9] text-[#0F172A] antialiased">
        {children}
      </body>
    </html>
  );
}
