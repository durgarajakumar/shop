import type { Metadata } from 'next';
import './globals.css';
import { AuthProvider } from '@/lib/auth-context';
import { ThemeProvider } from '@/lib/theme-context';
import { LoadingProvider } from '@/lib/loading-context';

export const metadata: Metadata = {
  title: 'Glorry Bibbles — Shop Management & Smart POS',
  description: 'Centralized Admin Dashboard, Smart POS Billing, Inventory Control & Auditor Reporting Platform',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="antialiased">
        <AuthProvider>
          <ThemeProvider>
            <LoadingProvider>{children}</LoadingProvider>
          </ThemeProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
