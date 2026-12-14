import type { Metadata, Viewport } from "next";
import "./globals.css";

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
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FFFFFF" },
    { media: "(prefers-color-scheme: dark)", color: "#000000" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="th" suppressHydrationWarning>
      <head>
        {/* ตั้งพื้นขาว/ดำที่ผู้ใช้เลือกไว้ก่อนวาดหน้า กันจอกะพริบ */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              'try{var t=localStorage.getItem("lightning-risk-design:theme");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}',
          }}
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
