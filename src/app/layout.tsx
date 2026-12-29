import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "Reel Finder",
  description: "Your saved reels, sorted by what they are about",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="bar">
          <Link href="/" className="brand">Reel Finder</Link>
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}
