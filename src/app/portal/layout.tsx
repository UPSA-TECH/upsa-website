import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import { PortalDataProvider } from './_lib/PortalDataProvider';
import { ToastProvider } from './_components/Toast';
import '@/styles/portal.css';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter', display: 'swap' });

export const metadata: Metadata = {
  title: { default: 'UPSA Portal', template: '%s | UPSA Portal' },
  description: 'UPSA Community & Mentor Portal. Find mentors, connect with professionals, and grow your network.',
  robots: { index: false, follow: false },
};

export const dynamic = 'force-dynamic';

export default function PortalRootLayout({ children }: { children: React.ReactNode }) {
  return (
    // portal.css scopes the portal's colors and font to this wrapper.
    <div className={`portal-root ${inter.variable}`}>
      <ToastProvider>
        <PortalDataProvider>{children}</PortalDataProvider>
      </ToastProvider>
    </div>
  );
}
