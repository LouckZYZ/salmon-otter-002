import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { VisualEditsMessenger } from "orchids-visual-edits";
import { AuthProvider } from "@/lib/auth-context";
import { SidebarProvider } from "@/lib/sidebar-context";
import { ExchangeProvider } from "@/lib/exchange-context";
import { SiteConfigProvider } from "@/lib/site-config-context";
import { Toaster } from "sonner";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "AI智能量化交易平台",
  description: "AI驱动的智能量化交易平台",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
            <AuthProvider>
              <SiteConfigProvider>
              <ExchangeProvider>
                <SidebarProvider>
                  {children}
                </SidebarProvider>
              </ExchangeProvider>
              </SiteConfigProvider>
            </AuthProvider>
        <Toaster theme="dark" position="top-right" richColors />
        <VisualEditsMessenger />
      </body>
    </html>
  );
}
