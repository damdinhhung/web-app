import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "BestTriathlon.vn - Bảng xếp hạng Triathlon Việt Nam",
    template: "%s | BestTriathlon.vn"
  },
  description: "Hệ thống tổng hợp tự động thành tích tốt nhất của các vận động viên ba môn phối hợp (Triathlon) người Việt trên toàn thế giới.",
  keywords: ["triathlon", "ironman", "vietnam", "bảng xếp hạng", "thành tích", "ba môn phối hợp"],
  authors: [{ name: "TriathlonViet" }],
  creator: "TriathlonViet",
  metadataBase: new URL("https://besttriathlon.vn"),
  openGraph: {
    type: "website",
    locale: "vi_VN",
    url: "https://besttriathlon.vn",
    siteName: "BestTriathlon.vn",
    title: "BestTriathlon.vn - Bảng xếp hạng Triathlon Việt Nam",
    description: "Hệ thống tổng hợp tự động thành tích tốt nhất của các vận động viên ba môn phối hợp (Triathlon) người Việt.",
    images: [
      {
        url: "/banner_728x90.png",
        width: 728,
        height: 90,
        alt: "BestTriathlon.vn Banner",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "BestTriathlon.vn - Bảng xếp hạng Triathlon Việt Nam",
    description: "Hệ thống tổng hợp tự động thành tích tốt nhất của các vận động viên ba môn phối hợp (Triathlon) người Việt.",
    images: ["/banner_728x90.png"],
  },
  icons: {
    icon: "/favicon.ico",
    shortcut: "/favicon.ico",
    apple: "/logo.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="vi"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
