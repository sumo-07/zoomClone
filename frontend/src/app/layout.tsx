import type { Metadata, Viewport } from "next";
import { MeetingSessionProvider } from "@/context/MeetingSessionContext";
import "@/styles/tokens.css";
import "@/styles/globals.css";
import "@/styles/utilities.css";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  title: "Zoom Workplace",
  description: "Video Conferencing, Cloud Phone, Webinars, Chat, Virtual Events",
  icons: {
    icon: "/zoom.png",
    shortcut: "/zoom.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        <MeetingSessionProvider>{children}</MeetingSessionProvider>
      </body>
    </html>
  );
}
