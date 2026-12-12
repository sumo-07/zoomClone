import type { Metadata } from "next";
import "@/styles/tokens.css";
import "@/styles/globals.css";
import "@/styles/utilities.css";

export const metadata: Metadata = {
  title: "Zoom Workplace",
  description: "Video Conferencing, Cloud Phone, Webinars, Chat, Virtual Events",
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
