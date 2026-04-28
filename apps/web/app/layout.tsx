import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "NexusRef",
  description: "AI-powered communication and document management workspace",
  applicationName: "NexusRef"
};

export const viewport: Viewport = {
  colorScheme: "light",
  themeColor: "#115e59",
  width: "device-width",
  initialScale: 1
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
