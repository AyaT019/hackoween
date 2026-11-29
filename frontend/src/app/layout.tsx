import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "OneCase — Shared Decision Support",
  description: "Bank & Insurer fraud investigation platform",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}
