import type { Metadata } from "next";
import { Kanit } from "next/font/google";
import "./globals.css";

const kanit = Kanit({
  subsets: ["thai", "latin"],
  weight: ["300", "400", "500", "600", "700"],
  variable: "--font-kanit",
});

export const metadata: Metadata = {
  title: "GameWork HRM — ระบบบริหารงานบุคคล",
  description: "ระบบ HR สำหรับลงเวลา จัดการพนักงาน วันลา ตารางกะ และแอดมินหลังบ้าน",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="th" className={kanit.variable}>
      <body className="font-[family-name:var(--font-kanit)] bg-zinc-100 text-zinc-800 antialiased">
        {children}
      </body>
    </html>
  );
}
