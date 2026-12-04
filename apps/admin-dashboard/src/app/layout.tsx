import React from 'react';
import './globals.css';
import { AuthProvider } from '@/lib/auth-context';

export const metadata = {
  title: 'YOTERS Admin Console',
  description: 'Operations, Finance, KYC, and Customer App CMS for YOTERS',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
