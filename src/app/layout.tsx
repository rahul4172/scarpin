import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/cinzel";
import "@fontsource-variable/dm-sans";
import "lenis/dist/lenis.css";
import "./globals.css";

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
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
