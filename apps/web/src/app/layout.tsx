import type { Metadata } from 'next';
import { Manrope, Newsreader, JetBrains_Mono } from 'next/font/google';
import './globals.css';
import { Providers } from '@/components/Providers';

const sans = Manrope({
  subsets: ['latin'],
  variable: '--font-sans',
  display: 'swap',
});

const serif = Newsreader({
  weight: ['400', '500'],
  style: ['normal', 'italic'],
  subsets: ['latin'],
  variable: '--font-serif',
  display: 'swap',
});

const mono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'ClientSphere | Enterprise CRM, Sales Pipeline & Workflow Automation',
  description:
    'Enterprise CRM platform built for teams managing leads, many-to-many contacts & companies, collaborative opportunities, sales forecasting, and audit-ready automation.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${serif.variable} ${mono.variable}`}>
      <body className="min-h-screen bg-[#f3f4f0] text-[#11181c] antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
