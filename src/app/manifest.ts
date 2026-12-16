import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "readChinese",
    short_name: "readChinese",
    description: "Learn Mandarin by reading real text with pinyin, audio, and tap-to-define",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#edf3f2",
    theme_color: "#edf3f2",
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
    shortcuts: [
      {
        name: "Library",
        short_name: "Library",
        url: "/library",
      },
      {
        name: "Review",
        short_name: "Review",
        url: "/review",
      },
    ],
  };
}
