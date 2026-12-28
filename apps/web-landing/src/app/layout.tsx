import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Yoters — Skip the Queue | Dine-In, Takeaway & Delivery in Bengaluru',
  description:
    'Discover top Bengaluru restaurants, scan QR codes to order at your table, pre-order takeaway, or get fast local delivery with Yoters.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="font-sans antialiased selection:bg-[#FF334B]/15 selection:text-[#FF334B]">
        {children}
      </body>
    </html>
  );
}
