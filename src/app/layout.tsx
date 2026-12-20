import type { Metadata } from "next";
import { Cormorant_Garamond } from "next/font/google";
import localFont from "next/font/local";
import type { ReactNode } from "react";
import "@fontsource-variable/cinzel";
import "@fontsource-variable/dm-sans";
import "lenis/dist/lenis.css";
import "./globals.css";

const lumos = localFont({
  src: "../../custom fonts/Lumoslatino-XA8K.ttf",
  variable: "--font-lumos",
  display: "swap",
});

const cormorant = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-cormorant",
  display: "swap",
});

export const metadata: Metadata = {
  title: "InnoFusion 4.0 | UEM Kolkata",
  description:
    "Explore InnoFusion 4.0, a 30-hour software and hardware hackathon hosted by the University of Engineering and Management, Kolkata.",
  icons: { icon: "/innofusion/mark.webp" },
};

export default function RootLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${lumos.variable} ${cormorant.variable}`}
    >
      <body>{children}</body>
    </html>
  );
}
