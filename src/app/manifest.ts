import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Bayanly",
    short_name: "Bayanly",
    description:
      "Your free, open-source writing assistant. Fix grammar, rewrite and translate text, and write professional emails — bring your own AI key.",
    start_url: "/",
    display: "standalone",
    background_color: "#fdf2e3",
    theme_color: "#12100e",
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
