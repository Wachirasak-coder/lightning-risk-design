import type { Metadata, Viewport } from "next";
import { Anuphan } from "next/font/google";
import "./globals.css";

const anuphan = Anuphan({
  subsets: ["thai", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-anuphan",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Lightning Risk & Design · ประเมินความเสี่ยงและออกแบบระบบป้องกันฟ้าผ่า",
  description:
    "ประเมินความเสี่ยงฟ้าผ่า (R1) และออกแบบระบบป้องกันฟ้าผ่า ทรงกลมกลิ้ง มุมป้องกัน ตาข่าย ตัวนำลงดิน ระยะแยก รากสายดิน และ SPD ตาม วสท. 2565 / IEC 62305 แจกฟรีโดย ElectricalEngineerNo.1",
  openGraph: {
    title: "Lightning Risk & Design",
    description: "ประเมินความเสี่ยงและออกแบบระบบป้องกันฟ้าผ่า ตาม วสท. 2565 ฟรี",
    type: "website",
  },
  icons: { icon: "/icon.svg" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#F2F5F5",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="th" className={anuphan.variable}>
      <body>{children}</body>
    </html>
  );
}
