// โหมดขาว/ดำ: ค่าที่ผู้ใช้กดเลือกเก็บในเครื่อง ไม่ได้เลือกไว้ให้ตามที่ตั้งในเครื่อง

export type Theme = "light" | "dark";

/** เก็บแยกจากค่าที่กรอก เพื่อไม่ให้ลิงก์แชร์และค่าที่จำไว้เปลี่ยน */
export const THEME_KEY = "lightning-risk-design:theme";

export function resolveTheme(stored: string | null, prefersDark: boolean): Theme {
  if (stored === "light" || stored === "dark") return stored;
  return prefersDark ? "dark" : "light";
}

/** รันก่อนวาดหน้า เพื่อไม่ให้จอกระพริบขาวตอนเปิดในโหมดดำ */
export const themeBootScript = `(function(){try{var s=localStorage.getItem(${JSON.stringify(THEME_KEY)});var d=window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").matches;document.documentElement.dataset.theme=(s==="light"||s==="dark")?s:(d?"dark":"light")}catch(e){document.documentElement.dataset.theme="light"}})();`;
