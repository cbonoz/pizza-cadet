import type { Metadata, Viewport } from 'next';
import { Bungee, Nunito } from 'next/font/google';
import './globals.css';

const bungee = Bungee({
  weight: '400',
  subsets: ['latin'],
  variable: '--font-bungee',
  display: 'swap',
});

const nunito = Nunito({
  subsets: ['latin'],
  variable: '--font-nunito',
  display: 'swap',
});

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://pizza-cadet.vercel.app';

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: 'Pizza Cadet — 3D Pinball',
  description:
    'Hot slices. Hot flippers. A neon-pizzeria pinball game: work lunch-rush tickets, climb from Dough Trainee to Slice Legend, and top the board.',
  applicationName: 'Pizza Cadet',
  openGraph: {
    title: 'Pizza Cadet — 3D Pinball',
    description: 'Hot slices. Hot flippers. A neon-pizzeria 3D pinball game in your browser.',
    type: 'website',
    url: '/',
    images: [{ url: '/og.png', width: 1200, height: 630, alt: 'Pizza Cadet — 3D Pinball' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Pizza Cadet — 3D Pinball',
    description: 'Hot slices. Hot flippers.',
    images: ['/og.png'],
  },
};

export const viewport: Viewport = {
  themeColor: '#0d1326',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${bungee.variable} ${nunito.variable}`}>
      <body className="min-h-dvh bg-[#0d1326] font-sans text-cream antialiased">{children}</body>
    </html>
  );
}
