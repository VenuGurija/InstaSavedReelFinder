import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { SearchBar } from "../components/search-bar";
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
          <Suspense><SearchBar /></Suspense>
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}
