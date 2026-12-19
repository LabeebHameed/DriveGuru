import type { Metadata, Viewport } from "next";
import { env } from "@/server/env";
import { Agentation } from "agentation";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "DriveGuru", template: "%s · DriveGuru" },
  icons: { icon: "/icon.svg", apple: "/icon-192.png" },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#17603f",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${GeistSans.variable} ${GeistMono.variable} h-full antialiased`}>
      <body className="min-h-full">
        {children}
        {/* Agentation: click-to-annotate feedback toolbar, local dev only (no MCP endpoint). */}
        {process.env.NODE_ENV === "development" && !env.adminPreview && <Agentation />}
      </body>
    </html>
  );
}
