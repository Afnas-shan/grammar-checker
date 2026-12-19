import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://grammar-checker-one.vercel.app"),
  applicationName: "Grammar Checker",
  title: "Grammar Checker",
  appleWebApp: {
    capable: true,
    title: "Grammar Checker",
    statusBarStyle: "black-translucent",
  },
  description:
    "Check grammar, spelling, clarity and tone, rewrite text, and write professional emails with AI. Works in any language.",
  openGraph: {
    title: "Grammar Checker",
    description:
      "Your free, open-source writing assistant. Fix grammar with simple explanations, rewrite text, and write professional emails — bring your own AI key.",
    url: "https://grammar-checker-one.vercel.app",
    siteName: "Grammar Checker",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Grammar Checker",
    description:
      "Your free, open-source writing assistant. Fix grammar with simple explanations, rewrite text, and write professional emails — bring your own AI key.",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#059669" },
    { media: "(prefers-color-scheme: dark)", color: "#0c1210" },
  ],
};

// Runs before first paint so the saved/system theme applies with no flash.
const themeInitScript = `(function(){try{var t=localStorage.getItem("grammar-checker:theme");if(t==="dark"||((t!=="light")&&window.matchMedia("(prefers-color-scheme: dark)").matches)){document.documentElement.classList.add("dark");}}catch(e){}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
