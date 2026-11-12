import React from 'react';

export const metadata = {
  title: 'Yoters Dine-In Ordering',
  description: 'Table QR ordering for Yoters restaurants',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1" />
      </head>
      <body>{children}</body>
    </html>
  );
}

