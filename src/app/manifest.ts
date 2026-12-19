import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Grammar Checker",
    short_name: "Grammar Checker",
    description:
      "Your free, open-source writing assistant. Fix grammar, rewrite and translate text, and write professional emails — bring your own AI key.",
    start_url: "/",
    display: "standalone",
    background_color: "#06231c",
    theme_color: "#06231c",
    icons: [
      {
        src: "/icon",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/apple-icon",
        sizes: "180x180",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/logo.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
  };
}
