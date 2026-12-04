import React from 'react';
import './globals.css';

export const metadata = {
  title: 'YOTERS Restaurant Portal',
  description: 'Kitchen Display System, Menu 86-ing, Tables & QR, and Payouts for YOTERS Partners',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
