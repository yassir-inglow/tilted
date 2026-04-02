import type { Metadata } from "next";

import "./globals.css";

export const metadata: Metadata = {
  title: "Tilted",
  description: "Turn screenshots into polished tilted mockups with depth and blur.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
