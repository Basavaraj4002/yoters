import React from 'react';

export const metadata = {
  title: 'Yoters Admin Dashboard',
  description: 'Operations and administration portal for Yoters platform',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

