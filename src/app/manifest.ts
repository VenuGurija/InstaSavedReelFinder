import type { MetadataRoute } from "next";

/** Lets phones install the site as an app. On Android, share_target then lists it in the share menu. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Reel Finder",
    short_name: "Reel Finder",
    description: "Your saved reels, sorted by what they are about",
    start_url: "/",
    display: "standalone",
    background_color: "#f2f5f4",
    theme_color: "#0b6b50",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    share_target: { action: "/share", method: "GET", params: { title: "title", text: "text", url: "url" } },
  };
}
