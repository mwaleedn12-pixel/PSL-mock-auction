import type { Metadata } from "next";
import "./globals.css";
import "@/components/playerIdentity.css";
import { AuctionProvider } from "@/context/AuctionContext";
import { AuctionLayoutShell } from "@/components/AuctionLayoutShell";

export const metadata: Metadata = {
  title: "Hammerdown | HBL PSL Auction Platform",
  description: "Run a live HBL PSL player auction with Hammerdown. Set up your player pool, invite franchise owners and let the bidding begin.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <link rel="preload" href="/hammerdown/dm-sans-semibold.ttf" as="font" type="font/ttf" crossOrigin="anonymous" />
      </head>
      <body className="min-h-screen">
        <AuctionProvider>
          <AuctionLayoutShell>{children}</AuctionLayoutShell>
        </AuctionProvider>
      </body>
    </html>
  );
}
