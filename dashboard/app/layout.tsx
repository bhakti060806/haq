import type { Metadata } from "next";
import "@fontsource/noto-sans-devanagari/400.css";
import "@fontsource/noto-sans-devanagari/600.css";
import "@fontsource/noto-sans-devanagari/700.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "Haq · CSC Operator Console",
  description: "Pension unblocker — SJSA / PFMS Sandbox Adapter",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="mr">
      <body>{children}</body>
    </html>
  );
}
