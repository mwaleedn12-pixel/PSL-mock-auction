import type { Metadata, Viewport } from "next";
import "./globals.css";
import "@/components/playerIdentity.css";
import "./identity.css";
import { AuctionProvider } from "@/context/AuctionContext";
import { AuctionLayoutShell } from "@/components/AuctionLayoutShell";

export const viewport: Viewport = { width: 1280, userScalable: true };

// Next 14 inserts initial-scale=1 even when omitted. Remove that constraint
// before first paint so WebKit and Chromium fit the canvas to either orientation.
// Never set a maximum zoom or intercept touch events.
const fitDesktop = `(() => {
  const fit = () => {
    const value = 'width=1280, user-scalable=yes';
    document.querySelectorAll('meta[name="viewport"]').forEach(tag => {
      if (tag.content !== value) tag.content = value;
    });
  };
  fit();
  const observer = new MutationObserver(fit);
  observer.observe(document.head, {
    childList: true, subtree: true, attributes: true, attributeFilter: ['content']
  });
  window.addEventListener('hd-viewport-ready', () => observer.disconnect(), {once:true});
})();`;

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
        <script dangerouslySetInnerHTML={{__html: fitDesktop}} />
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
