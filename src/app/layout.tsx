import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { SearchBar } from "../components/search-bar";
import { signOut } from "./login/actions";
import { isLocal, isOwner } from "./owner";
import "./globals.css";

export const metadata: Metadata = {
  title: "Reel Finder",
  description: "Your saved reels, sorted by what they are about",
  robots: { index: false, follow: false },
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const signedIn = await isOwner();
  return (
    <html lang="en">
      <body>
        <header className="bar">
          <Link href="/" className="brand">Reel Finder</Link>
          {signedIn && <Suspense><SearchBar /></Suspense>}
          {signedIn && !isLocal() && <form action={signOut}><button type="submit">Sign out</button></form>}
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}
