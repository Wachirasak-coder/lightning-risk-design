"use client";

import { useEffect, useMemo, useState } from "react";
import {
  computeAll,
  fmt,
  sci,
  sphereSag,
  LEVEL_LABEL,
  PRESETS,
  RT,
  SPHERE_R,
  type AllResults,
  type BuildingType,
  type DesignInput,
  type Earthing,
  type LineInstall,
  type LpsClass,
  type Medium,
  type Phases,
  type RiskFactors,
  type RiskInput,
  type Surroundings,
} from "../lib/calc.ts";

/* ---------------- ค่าตั้งต้น ---------------- */

// ใส่ลิงก์เพจ Facebook ของ ElectricalEngineerNo.1 ที่นี่ (ว่างไว้ = แสดงเป็นข้อความ)
const PAGE_URL = "https://www.facebook.com/share/1EnookGPUD/";
const STORE_KEY = "lightning-risk-design:v1";

type Num = string; // เก็บค่าที่พิมพ์เป็นข้อความ เพื่อให้ลบแล้วพิมพ์ใหม่ได้

interface LineState {
  present: boolean;
  install: LineInstall;
  length: Num;
}

interface AppState {
  open: number; // 0–4 = ขั้นที่เปิดอยู่, 5 = ทุกขั้นเสร็จ
  done: boolean[];
  type: BuildingType;
  L: Num;
  W: Num;
  H: Num;
  ngMode: "td" | "ng";
  td: Num;
  ng: Num;
  surroundings: Surroundings;
  power: LineState;
  telecom: LineState;
  factors: Record<keyof RiskFactors, Num>;
  rodHeight: Num;
  classOverride: LpsClass | null;
  sepLength: Num;
  medium: Medium;
  rho: Num;
  phases: Phases;
  earthingSys: Earthing;
}

const strFactors = (f: RiskFactors) =>
  Object.fromEntries(Object.entries(f).map(([k, v]) => [k, String(v)])) as Record<keyof RiskFactors, Num>;

const INITIAL: AppState = {
  open: 0,
  done: [false, false, false, false, false],
  type: "office",
  L: "30",
  W: "20",
  H: "15",
  ngMode: "td",
  td: "80",
  ng: "8",
  surroundings: "similar",
  power: { present: true, install: "overhead", length: "1000" },
  telecom: { present: true, install: "overhead", length: "1000" },
  factors: strFactors(PRESETS.office.factors),
  rodHeight: "3",
  classOverride: null,
  sepLength: "15",
  medium: "air",
  rho: "100",
  phases: "3P",
  earthingSys: "TN",
};

const num = (s: Num, fallback = 0) => {
  const n = parseFloat(String(s).replace(/,/g, ""));
  return isFinite(n) && n >= 0 ? n : fallback;
};

function toInputs(s: AppState): { r: RiskInput; d: DesignInput } {
  const f = Object.fromEntries(
    Object.entries(s.factors).map(([k, v]) => [k, num(v, (PRESETS[s.type].factors as unknown as Record<string, number>)[k])]),
  ) as unknown as RiskFactors;
  if (!(f.uw > 0)) f.uw = 2.5;
  return {
    r: {
      type: s.type,
      L: Math.max(1, num(s.L, 1)),
      W: Math.max(1, num(s.W, 1)),
      H: Math.max(1, num(s.H, 1)),
      ngMode: s.ngMode,
      td: num(s.td),
      ng: num(s.ng),
      surroundings: s.surroundings,
      power: { present: s.power.present, install: s.power.install, length: num(s.power.length) },
      telecom: { present: s.telecom.present, install: s.telecom.install, length: num(s.telecom.length) },
      factors: f,
    },
    d: {
      rodHeight: num(s.rodHeight, 0),
      rho: num(s.rho, 100),
      phases: s.phases,
      earthingSys: s.earthingSys,
      sepLength: num(s.sepLength, 0),
      medium: s.medium,
      classOverride: s.classOverride,
    },
  };
}

/* ---------------- เก็บ/แชร์ค่า ---------------- */

function encodeState(s: AppState): string {
  const json = JSON.stringify({ ...s, open: 5, done: [true, true, true, true, true] });
  const b64 = btoa(unescape(encodeURIComponent(json)));
  return b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function decodeState(code: string): AppState | null {
  try {
    const b64 = code.replace(/-/g, "+").replace(/_/g, "/");
    const json = decodeURIComponent(escape(atob(b64)));
    return sanitize(JSON.parse(json));
  } catch {
    return null;
  }
}
function sanitize(x: unknown): AppState | null {
  if (!x || typeof x !== "object") return null;
  const o = x as Partial<AppState>;
  const merged: AppState = {
    ...INITIAL,
    ...o,
    power: { ...INITIAL.power, ...(o.power ?? {}) },
    telecom: { ...INITIAL.telecom, ...(o.telecom ?? {}) },
    factors: { ...INITIAL.factors, ...(o.factors ?? {}) },
  };
  if (!(merged.type in PRESETS)) merged.type = INITIAL.type;
  if (!Array.isArray(merged.done) || merged.done.length !== 5) merged.done = INITIAL.done;
  return merged;
}

/* ---------------- ส่วนประกอบเล็ก ---------------- */

function NumField(props: { value: Num; onChange: (v: Num) => void; unit: string; label?: string; step?: string }) {
  return (
    <label className="field">
      <input
        inputMode="decimal"
        value={props.value}
        onChange={(e) => props.onChange(e.target.value.replace(/[^0-9.,]/g, ""))}
        aria-label={props.label}
      />
      <span className="unit">{props.unit}</span>
    </label>
  );
}

function Chips<T extends string>(props: { value: T; options: { v: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="chips">
      {props.options.map((o) => (
        <button key={o.v} type="button" className={"chip" + (props.value === o.v ? " on" : "")} onClick={() => props.onChange(o.v)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Seg<T extends string>(props: { value: T; options: { v: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="seg">
      {props.options.map((o) => (
        <button key={o.v} type="button" className={props.value === o.v ? "on" : ""} onClick={() => props.onChange(o.v)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

const Tick = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </svg>
);

const Logo = () => (
  <svg className="logo" viewBox="0 0 64 64" aria-hidden>
    <rect width="64" height="64" rx="16" fill="#4A9A96" />
    <path d="M36 8 18 36h12l-4 20 20-30H34z" fill="#FFFFFF" />
  </svg>
);

/* ---------------- ไอคอนเส้นบาง (วาดเอง) ---------------- */

const Ico = ({ children }: { children: React.ReactNode }) => (
  <svg className="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    {children}
  </svg>
);
const STEP_ICONS = [
  // ประเมินความเสี่ยง: เกจครึ่งวง
  <Ico key="0"><path d="M3.5 16a8.5 8.5 0 0 1 17 0" /><path d="M12 16l4-5" /><circle cx="12" cy="16" r="1.2" /><path d="M3.5 19.5h17" /></Ico>,
  // ตัวนำล่อฟ้า: หลังคากับหัวล่อฟ้า
  <Ico key="1"><path d="M12 3v7" /><path d="M10.5 4.5 12 3l1.5 1.5" /><path d="M4 21V12l8-2 8 2v9" /><path d="M9 21v-4h6v4" /></Ico>,
  // ตัวนำลงดิน: อาคารกับสายลงดิน
  <Ico key="2"><rect x="5" y="4" width="10" height="16" rx="1.5" /><path d="M19 4v13" /><path d="M16.5 14.5 19 17l2.5-2.5" /><path d="M8 8h4M8 12h4" /></Ico>,
  // ระยะแยกและรากสายดิน: สัญลักษณ์ดิน
  <Ico key="3"><path d="M12 3v9" /><path d="M5 12h14" /><path d="M7.5 15.5h9" /><path d="M10 19h4" /></Ico>,
  // SPD: กล่องกับคลื่นกระชาก
  <Ico key="4"><rect x="4" y="4" width="16" height="16" rx="3" /><path d="M7 13h3l1.5-4 2 7 1.5-3h2" /></Ico>,
];
const IcoSummary = () => (
  <Ico><rect x="5" y="3.5" width="14" height="17" rx="2" /><path d="M8.5 8h7M8.5 12h7M8.5 16h4" /></Ico>
);
const IcoMoon = () => (
  <Ico><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" /></Ico>
);
const IcoSun = () => (
  <Ico><circle cx="12" cy="12" r="4" /><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" /></Ico>
);

/* ---------------- ขาว/ดำ (เก็บแยกจากค่าที่กรอก) ---------------- */

const THEME_KEY = "lightning-risk-design:theme";
type Theme = "light" | "dark";
const systemTheme = (): Theme =>
  typeof window !== "undefined" && window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";

/* ---------------- เกจความเสี่ยง ---------------- */

const LOG_MIN = -7;
const LOG_MAX = -3;
const pos = (v: number) => {
  if (v <= 0) return 0;
  const p = ((Math.log10(v) - LOG_MIN) / (LOG_MAX - LOG_MIN)) * 100;
  return Math.max(0, Math.min(100, p));
};

function Gauge({ res, compact }: { res: AllResults; compact?: boolean }) {
  const base = res.risk.levels[0].R1;
  const prot = res.risk.levels.find((l) => l.level === res.cls)!.R1;
  return (
    <div className="gauge">
      <div className="track" role="img" aria-label={`R1 ไม่ติดตั้ง ${sci(base)} ติดตั้ง ${res.cls} ${sci(prot)} เกณฑ์ ${sci(RT)}`}>
        <span className="rt" />
        <span className="dot base" style={{ left: pos(base) + "%" }} />
        <span className="dot prot" style={{ left: pos(prot) + "%" }} />
      </div>
      {!compact && (
        <>
          <div className="scale">
            <span>10⁻⁷</span>
            <span>10⁻⁶</span>
            <span>เกณฑ์ 10⁻⁵</span>
            <span>10⁻⁴</span>
            <span>10⁻³</span>
          </div>
          <div className="legend">
            <span>
              <i className="lg-base" />
              ไม่ติดตั้ง {sci(base)}
            </span>
            <span>
              <i className="lg-prot" />
              Class {res.cls} {sci(prot)}
            </span>
          </div>
        </>
      )}
    </div>
  );
}

/* ---------------- ภาพด้านข้างอาคาร ---------------- */

function Sketch({ L, H, h, cls, nDown, angle }: { L: number; H: number; h: number; cls: LpsClass; nDown: number; angle: number | null }) {
  const r = SPHERE_R[cls];
  const Ht = H + Math.max(0, h);
  // ทรงกลมด้านนอกแตะปลายหัวล่อฟ้าและพื้น
  const reach = Ht <= r ? Math.sqrt(r * r - (r - Ht) * (r - Ht)) : r;
  // มองเห็นด้านข้างอาคารพอประมาณ ไม่ให้ทรงกลมใหญ่จนอาคารเล็กเกินไป
  const side = Math.min(reach, Math.max(L * 0.6, 10));
  const x0 = -side - 3;
  const x1 = L + side + 3;
  const top = Math.max(Ht + 6, Ht * 1.6);
  const VW = 360;
  const VH = 220;
  const sc = Math.min(VW / (x1 - x0), (VH - 24) / top);
  const ox = (VW - (x1 - x0) * sc) / 2 - x0 * sc;
  const gy = VH - 14;
  const X = (x: number) => ox + x * sc;
  const Y = (y: number) => gy - y * sc;

  const sag = sphereSag(cls, L);
  const midTouchesRoof = sag === null || sag > h;
  const cyMid = sag === null ? null : Ht + Math.sqrt(r * r - (L / 2) * (L / 2));

  const downs = Array.from({ length: Math.min(nDown, 12) }, (_, i) => (nDown <= 1 ? L / 2 : (i * L) / (Math.min(nDown, 12) - 1)));
  const tan = angle === null ? null : Math.tan((angle * Math.PI) / 180);

  return (
    <svg viewBox={`0 0 ${VW} ${VH}`} role="img" aria-label="ภาพด้านข้างอาคารพร้อมทรงกลมกลิ้งและหัวล่อฟ้า">
      <defs>
        <clipPath id="sk">
          <rect x="0" y="0" width={VW} height={gy} />
        </clipPath>
      </defs>
      <g clipPath="url(#sk)">
        {/* ทรงกลมด้านนอก */}
        {Ht <= r && (
          <>
            <circle className="sk-sphere" cx={X(-reach)} cy={Y(r)} r={r * sc} strokeDasharray="4 4" />
            <circle className="sk-sphere" cx={X(L + reach)} cy={Y(r)} r={r * sc} strokeDasharray="4 4" />
          </>
        )}
        {/* ทรงกลมระหว่างหัวล่อฟ้า */}
        {cyMid !== null && (
          <circle className={"sk-sphere" + (midTouchesRoof ? " hit" : "")} cx={X(L / 2)} cy={Y(cyMid)} r={r * sc} strokeDasharray="4 4" />
        )}
        {/* มุมป้องกัน */}
        {tan !== null && h > 0 && (
          <>
            {/* กรวยมุมป้องกันวัดจากระดับหลังคา */}
            <polygon className="sk-cone" points={`${X(0)},${Y(Ht)} ${X(-h * tan)},${Y(H)} ${X(h * tan)},${Y(H)}`} strokeDasharray="2 3" />
            <polygon className="sk-cone" points={`${X(L)},${Y(Ht)} ${X(L - h * tan)},${Y(H)} ${X(L + h * tan)},${Y(H)}`} strokeDasharray="2 3" />
          </>
        )}
      </g>
      {/* อาคาร */}
      <rect className="sk-bldg" x={X(0)} y={Y(H)} width={L * sc} height={H * sc} rx="3" strokeWidth="1.5" />
      {/* ตัวนำลงดิน */}
      {downs.map((x, i) => (
        <line key={i} className="sk-down" x1={X(x)} y1={Y(H)} x2={X(x)} y2={gy} strokeWidth="2" />
      ))}
      {/* หัวล่อฟ้า */}
      {h > 0 &&
        [0, L].map((x) => (
          <g key={x}>
            <line className="sk-rod" x1={X(x)} y1={Y(H)} x2={X(x)} y2={Y(Ht)} strokeWidth="2.5" />
            <circle className="sk-tip" cx={X(x)} cy={Y(Ht)} r="3" />
          </g>
        ))}
      {/* พื้นดิน */}
      <line className="sk-ground" x1="0" y1={gy} x2={VW} y2={gy} strokeWidth="1.5" />
      <text className="sk-text" x={X(L / 2)} y={gy + 12} textAnchor="middle" fontSize="10">
        {fmt(L, 1)} ม.
      </text>
    </svg>
  );
}

/* ---------------- ตัวแอป ---------------- */

const TYPE_OPTIONS = (Object.keys(PRESETS) as BuildingType[]).map((k) => ({ v: k, label: PRESETS[k].label }));
const SURR_OPTIONS: { v: Surroundings; label: string }[] = [
  { v: "higher", label: "มีสิ่งที่สูงกว่าล้อม" },
  { v: "similar", label: "มีสิ่งที่สูงเท่ากัน" },
  { v: "isolated", label: "อยู่โดดเดี่ยว" },
  { v: "hilltop", label: "อยู่บนยอดเนิน" },
];

const FACTOR_OPTIONS: Record<string, { label: string; opts: [string, string][] }> = {
  rt: { label: "ชนิดพื้นผิว (rt)", opts: [["0.01", "ดิน/คอนกรีต 10⁻²"], ["0.001", "หินอ่อน/กระเบื้อง 10⁻³"], ["0.0001", "กรวด/พรม 10⁻⁴"], ["0.00001", "ยางมะตอย/ไม้ 10⁻⁵"]] },
  rp: { label: "มาตรการดับเพลิง (rp)", opts: [["1", "ไม่มี 1"], ["0.5", "ถังดับเพลิง/สัญญาณมือ 0.5"], ["0.2", "ระบบอัตโนมัติ 0.2"]] },
  rf: { label: "ความเสี่ยงไฟไหม้ (rf)", opts: [["1", "เสี่ยงระเบิด Zone 0/20 1"], ["0.1", "สูง หรือ Zone 1/21 10⁻¹"], ["0.01", "ปกติ 10⁻²"], ["0.001", "ต่ำ หรือ Zone 2/22 10⁻³"], ["0", "ไม่มี 0"]] },
  hz: { label: "อันตรายพิเศษ (hz)", opts: [["1", "ไม่มี 1"], ["2", "ตื่นตระหนกต่ำ (≤100 คน) 2"], ["5", "ปานกลาง/อพยพยาก 5"], ["10", "ตื่นตระหนกสูง (>1,000 คน) 10"], ["20", "อันตรายต่อพื้นที่รอบ 20"]] },
  LF: { label: "ความสูญเสียจากไฟไหม้ (LF)", opts: [["0.1", "รพ./โรงแรม/โรงเรียน/เสี่ยงระเบิด 10⁻¹"], ["0.05", "สถานบันเทิง/ศาสนสถาน 5×10⁻²"], ["0.02", "อุตสาหกรรม/พาณิชย์ 2×10⁻²"], ["0.01", "อื่นๆ 10⁻²"]] },
  LT: { label: "ความสูญเสียจากแรงดันสัมผัส (LT)", opts: [["0.01", "ทั่วไป 10⁻²"]] },
};

export default function LightningApp() {
  const [s, setS] = useState<AppState>(INITIAL);
  const [loaded, setLoaded] = useState(false);
  const [toast, setToast] = useState("");
  const [theme, setTheme] = useState<Theme>("light");

  useEffect(() => {
    let t: Theme = systemTheme();
    try {
      const saved = localStorage.getItem(THEME_KEY);
      if (saved === "light" || saved === "dark") t = saved;
    } catch {
      /* ไม่เป็นไร */
    }
    setTheme(t);
  }, []);
  const toggleTheme = () => {
    const t: Theme = theme === "dark" ? "light" : "dark";
    setTheme(t);
    document.documentElement.dataset.theme = t;
    try {
      localStorage.setItem(THEME_KEY, t);
    } catch {
      /* ไม่เป็นไร */
    }
  };

  useEffect(() => {
    const m = location.hash.match(/s=([A-Za-z0-9_-]+)/);
    const fromLink = m ? decodeState(m[1]) : null;
    if (fromLink) {
      setS(fromLink);
      history.replaceState(null, "", location.pathname);
    } else {
      try {
        const saved = localStorage.getItem(STORE_KEY);
        const st = saved ? sanitize(JSON.parse(saved)) : null;
        if (st) setS(st);
      } catch {
        /* ไม่เป็นไร */
      }
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(s));
    } catch {
      /* ไม่เป็นไร */
    }
  }, [s, loaded]);

  const { r, d } = useMemo(() => toInputs(s), [s]);
  const res = useMemo(() => computeAll(r, d), [r, d]);
  const up = (patch: Partial<AppState>) => setS((p) => ({ ...p, ...patch }));
  const flash = (t: string) => {
    setToast(t);
    setTimeout(() => setToast(""), 2200);
  };

  const toTop = () => setTimeout(() => window.scrollTo({ top: 0, behavior: "smooth" }), 30);
  const goto = (i: number) => {
    setS((p) => ({ ...p, open: i }));
    toTop();
  };
  const next = (i: number) => {
    setS((p) => {
      const done = [...p.done];
      done[i] = true;
      const nextOpen = done.findIndex((x, k) => !x && k > i);
      return { ...p, done, open: nextOpen === -1 ? 5 : nextOpen };
    });
    toTop();
  };

  const risk = res.risk;
  const required = risk.required;
  const reqText =
    required === null ? "แม้ Class I ก็ยังไม่ผ่าน" : required === "none" ? "ไม่ต้องติดตั้ง" : `ต้องติดตั้ง Class ${required}`;
  const clsNote =
    res.classSource === "override"
      ? "เลือกเอง"
      : res.classSource === "minimum"
        ? "ขั้นต่ำ ถ้าจะติดตั้ง"
        : "จากผลประเมิน";
  const sag = sphereSag(res.cls, r.L);
  const roofTouched = sag === null || sag > d.rodHeight;

  /* ---------- ข้อความสรุป ---------- */
  const summaryLines = [
    `Lightning Risk & Design (วสท. 2565 / IEC 62305)`,
    `อาคาร: ${PRESETS[r.type].label} ${fmt(r.L)}×${fmt(r.W)}×${fmt(r.H)} ม. Ng ${fmt(risk.Ng)}`,
    `R1 ไม่ติดตั้ง: ${sci(risk.levels[0].R1)} (เกณฑ์ 1×10⁻⁵) → ${reqText}`,
    `ออกแบบ Class ${res.cls} (${clsNote})`,
    `ทรงกลมกลิ้ง r = ${res.air.sphereR} ม. | ตาข่าย ${res.air.mesh}×${res.air.mesh} ม.`,
    `มุมป้องกันหัวล่อฟ้า ${fmt(d.rodHeight)} ม.: ${res.air.angle === null ? "ใช้ไม่ได้" : fmt(res.air.angle, 0) + "°"}`,
    `ตัวนำลงดิน ${res.down.count} เส้น (ห่างไม่เกิน ${res.down.spacing} ม.)`,
    `ระยะแยก s = ${fmt(res.sep.s, 2)} ม. (l = ${fmt(d.sepLength)} ม.)`,
    `รากสายดิน l1 = ${fmt(res.earth.l1, 1)} ม. (ρ ${fmt(d.rho)} Ω·m)`,
    `SPD Type 1 ที่ตู้เมน Iimp ${fmt(res.spd.type1.iimpPerPole, 2)} kA/ขั้ว${res.spd.type1.iimpNPe ? `, N–PE ${fmt(res.spd.type1.iimpNPe)} kA` : ""} | Type 2 ที่ตู้ย่อย In ${res.spd.type2.inKa} kA`,
    `ผลเบื้องต้น ต้องให้วิศวกรตรวจสอบ · แจกฟรีโดย ElectricalEngineerNo.1`,
  ];

  const copyText = async () => {
    try {
      await navigator.clipboard.writeText(summaryLines.join("\n"));
      flash("คัดลอกผลแล้ว");
    } catch {
      flash("คัดลอกไม่ได้ ลองแคปหน้าจอแทน");
    }
  };
  const shareLink = async () => {
    const url = `${location.origin}${location.pathname}#s=${encodeState(s)}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: "Lightning Risk & Design", url });
        return;
      }
      await navigator.clipboard.writeText(url);
      flash("คัดลอกลิงก์แล้ว");
    } catch {
      /* ผู้ใช้ยกเลิก */
    }
  };
  const reset = () => {
    if (confirm("ล้างค่าที่กรอกทั้งหมด แล้วเริ่มใหม่?")) setS(INITIAL);
  };

  /* ---------- สรุปบรรทัดเดียวของแต่ละขั้น ---------- */
  const folds = [
    `${PRESETS[r.type].label} · R1 ${sci(risk.levels[0].R1)} · ${reqText}`,
    `Class ${res.cls} · r ${res.air.sphereR} ม. · ตาข่าย ${res.air.mesh} ม. · มุม ${res.air.angle === null ? "–" : fmt(res.air.angle, 0) + "°"}`,
    `${res.down.count} เส้น · ห่าง ${fmt(res.down.actualSpacing, 1)} ม.`,
    `s = ${fmt(res.sep.s, 2)} ม. · l1 = ${fmt(res.earth.l1, 1)} ม.`,
    `Type 1 ${fmt(res.spd.type1.iimpPerPole, 2)} kA/ขั้ว · Type 2 ${res.spd.type2.inKa} kA`,
  ];
  const titles = ["ประเมินความเสี่ยง", "ตัวนำล่อฟ้า", "ตัวนำลงดิน", "ระยะแยกและรากสายดิน", "เลือก SPD"];

  const factorKeys = ["rt", "rp", "rf", "hz", "LF"] as const;

  const stepBody = (i: number) => {
    switch (i) {
      case 0:
        return (
          <>
            <span className="label">ประเภทอาคาร</span>
            <div className="typegrid">
              {TYPE_OPTIONS.map((o) => (
                <button
                  key={o.v}
                  type="button"
                  className={"chip" + (s.type === o.v ? " on" : "")}
                  onClick={() => up({ type: o.v, factors: strFactors(PRESETS[o.v].factors) })}
                >
                  {o.label}
                </button>
              ))}
            </div>
            <p className="hint">{PRESETS[s.type].note}</p>

            <span className="label">ขนาดอาคาร</span>
            <div className="grid3">
              <div>
                <div className="mini">ยาว</div>
                <NumField value={s.L} onChange={(v) => up({ L: v })} unit="ม." label="ยาว" />
              </div>
              <div>
                <div className="mini">กว้าง</div>
                <NumField value={s.W} onChange={(v) => up({ W: v })} unit="ม." label="กว้าง" />
              </div>
              <div>
                <div className="mini">สูง</div>
                <NumField value={s.H} onChange={(v) => up({ H: v })} unit="ม." label="สูง" />
              </div>
            </div>

            <span className="label">
              ความถี่ฟ้าผ่า{" "}
              <Seg
                value={s.ngMode}
                options={[
                  { v: "td", label: "วันฟ้าคะนอง Td" },
                  { v: "ng", label: "กรอก Ng เอง" },
                ]}
                onChange={(v) => up({ ngMode: v })}
              />
            </span>
            {s.ngMode === "td" ? (
              <>
                <NumField value={s.td} onChange={(v) => up({ td: v })} unit="วัน/ปี" label="วันฟ้าคะนองต่อปี" />
                <p className="hint">
                  ดูค่าจากแผนที่วันฟ้าคะนองของกรมอุตุนิยมวิทยา แอปคิด Ng = 0.1 × Td = <b className="num">{fmt(risk.Ng)}</b> ครั้ง/กม.²/ปี
                </p>
              </>
            ) : (
              <NumField value={s.ng} onChange={(v) => up({ ng: v })} unit="ครั้ง/กม.²/ปี" label="Ng" />
            )}

            <span className="label">สภาพรอบอาคาร</span>
            <Chips value={s.surroundings} options={SURR_OPTIONS} onChange={(v) => up({ surroundings: v })} />

            <span className="label">สายที่เข้าอาคาร</span>
            {(["power", "telecom"] as const).map((k) => {
              const ln = s[k];
              const set = (p: Partial<LineState>) => up({ [k]: { ...ln, ...p } } as Partial<AppState>);
              return (
                <div key={k} className={"line" + (ln.present ? "" : " off")}>
                  <button type="button" className={"switch" + (ln.present ? " on" : "")} onClick={() => set({ present: !ln.present })}>
                    <i />
                    <span className="name">{k === "power" ? "สายไฟฟ้า" : "สายสื่อสาร"}</span>
                  </button>
                  <div className="ctrl">
                    {ln.present ? (
                      <>
                        <Seg
                          value={ln.install}
                          options={[
                            { v: "overhead", label: "บนอากาศ" },
                            { v: "buried", label: "ฝังดิน" },
                          ]}
                          onChange={(v) => set({ install: v })}
                        />
                        <NumField value={ln.length} onChange={(v) => set({ length: v })} unit="ม." label="ความยาวสาย" />
                      </>
                    ) : (
                      <span className="hint">ไม่มีสายนี้</span>
                    )}
                  </div>
                </div>
              );
            })}

            <details className="adv">
              <summary>ตั้งค่าเพิ่มเติม (ค่าตัวคูณตามประเภทอาคาร)</summary>
              <div className="grid2">
                {factorKeys.map((k) => (
                  <div key={k}>
                    <span className="label">{FACTOR_OPTIONS[k].label}</span>
                    <select value={s.factors[k]} onChange={(e) => up({ factors: { ...s.factors, [k]: e.target.value } })}>
                      {!FACTOR_OPTIONS[k].opts.some(([v]) => v === s.factors[k]) && <option value={s.factors[k]}>{s.factors[k]}</option>}
                      {FACTOR_OPTIONS[k].opts.map(([v, l]) => (
                        <option key={v} value={v}>
                          {l}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
                <div>
                  <span className="label">ชั่วโมงที่มีคนอยู่ต่อปี (tz)</span>
                  <NumField value={s.factors.tz} onChange={(v) => up({ factors: { ...s.factors, tz: v } })} unit="ชม." />
                </div>
                <div>
                  <span className="label">แรงดันทนอิมพัลส์อุปกรณ์ (Uw)</span>
                  <NumField value={s.factors.uw} onChange={(v) => up({ factors: { ...s.factors, uw: v } })} unit="kV" />
                </div>
              </div>
              <p className="note">
                ค่าตั้งต้นมาจากตาราง IEC 62305-2 Annex C ตามประเภทอาคารที่เลือก ไม่มีชีลด์สายภายใน (KS = 1) และสายแรงต่ำ (CT = 1)
                {risk.internalRisk ? " อาคารประเภทนี้นับ RC RM RW RZ ด้วย" : ""}
              </p>
            </details>

            <div className="out">
              <h3>ผลประเมินความเสี่ยงต่อชีวิต R1 (เกณฑ์ 1 × 10⁻⁵)</h3>
              <table className="levels">
                <tbody>
                  {risk.levels.map((l) => (
                    <tr key={l.level} className={l.level === required ? "pick" : ""}>
                      <td>{LEVEL_LABEL[l.level]}</td>
                      <td className="num">{sci(l.R1)}</td>
                      <td className={l.pass ? "ok" : "no"}>{l.pass ? "ผ่าน" : "ไม่ผ่าน"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="note">
                ND = {fmt(risk.ND, 4)} ครั้ง/ปี · NL รวม = {fmt(risk.NL, 3)} ครั้ง/ปี · AD = {fmt(risk.AD, 0)} ม.² · แต่ละ Class คิดพร้อม SPD ที่เข้าคู่กัน
              </p>
              {required === null && (
                <div className="warn">แม้ติดตั้ง Class I และ SPD แล้ว R1 ยังเกินเกณฑ์ ต้องเพิ่มมาตรการอื่น เช่น ลดความเสี่ยงไฟไหม้ หรือติดระบบดับเพลิงอัตโนมัติ</div>
              )}
            </div>
          </>
        );
      case 1:
        return (
          <>
            <span className="label">ความสูงหัวล่อฟ้าเหนือหลังคา</span>
            <NumField value={s.rodHeight} onChange={(v) => up({ rodHeight: v })} unit="ม." label="ความสูงหัวล่อฟ้า" />
            <span className="label">Class ที่ใช้ออกแบบ</span>
            <div className="chips">
              <button type="button" className={"chip" + (s.classOverride === null ? " on" : "")} onClick={() => up({ classOverride: null })}>
                ตามผลประเมิน
              </button>
              {(["I", "II", "III", "IV"] as LpsClass[]).map((c) => (
                <button key={c} type="button" className={"chip" + (s.classOverride === c ? " on" : "")} onClick={() => up({ classOverride: c })}>
                  Class {c}
                </button>
              ))}
            </div>
            {res.classSource === "minimum" && <p className="hint">ผลประเมินบอกว่าไม่ต้องติดตั้ง ถ้าจะติดตั้งแอปใช้ Class IV เป็นขั้นต่ำ</p>}
            <div className="out">
              <h3>Class {res.cls} ({clsNote})</h3>
              <dl className="kv">
                <dt>รัศมีทรงกลมกลิ้ง</dt>
                <dd className="num">{res.air.sphereR} ม.</dd>
                <dt>ขนาดตาข่าย</dt>
                <dd className="num">
                  {res.air.mesh} × {res.air.mesh} ม.
                </dd>
                <dt>มุมป้องกันที่ความสูง {fmt(d.rodHeight)} ม. *</dt>
                <dd className="num">{res.air.angle === null ? "ใช้ไม่ได้" : fmt(res.air.angle, 0) + "°"}</dd>
                <dt>รัศมีป้องกันที่ระดับหลังคา (มุมป้องกัน)</dt>
                <dd className="num">{res.air.angleRadius === null ? "–" : fmt(res.air.angleRadius, 2) + " ม."}</dd>
                <dt>รัศมีป้องกันที่ระดับหลังคา (ทรงกลมกลิ้ง)</dt>
                <dd className="num">{fmt(res.air.sphereGroundRadius, 2)} ม.</dd>
                <dt>กระแสฟ้าผ่าต่ำสุดที่ดักได้</dt>
                <dd className="num">
                  {res.air.iMin} kA (r = {fmt(res.air.strikeDist, 1)} ม.)
                </dd>
              </dl>
              {res.air.angle === null && d.rodHeight > 0 && (
                <div className="warn">หัวล่อฟ้าสูงเกิน {res.air.maxAngleHeight} ม. ใช้วิธีมุมป้องกันไม่ได้ ให้ใช้ทรงกลมกลิ้งหรือตาข่าย</div>
              )}
              {roofTouched && (
                <div className="warn">
                  หัวล่อฟ้าที่ขอบหลังคาสองด้านห่างกัน {fmt(r.L, 1)} ม. ทรงกลมจะแตะหลังคาตรงกลาง
                  {sag !== null ? ` (ล่วงล้ำ ${fmt(sag, 2)} ม.)` : ""} ต้องเพิ่มหัวล่อฟ้ากลางหลังคาหรือใช้ตาข่าย
                </div>
              )}
              <p className="note">* มุมป้องกันคิดจากทรงกลมกลิ้งแบบพื้นที่เท่ากัน ตรงกับกราฟ Figure 1 ประมาณ ±1° เป็นค่าประมาณ ให้ตรวจกับต้นฉบับ</p>
            </div>
          </>
        );
      case 2:
        return (
          <>
            <p className="lead">ใช้ขนาดอาคารจากขั้นที่ 1 ไม่ต้องกรอกเพิ่ม</p>
            <div className="out">
              <div className="big num">{res.down.count} เส้น</div>
              <dl className="kv" style={{ marginTop: 8 }}>
                <dt>เส้นรอบรูปอาคาร</dt>
                <dd className="num">{fmt(res.down.perimeter, 1)} ม.</dd>
                <dt>ระยะห่างไม่เกิน (Class {res.cls})</dt>
                <dd className="num">{res.down.spacing} ม.</dd>
                <dt>ระยะห่างจริงเมื่อเฉลี่ยรอบอาคาร</dt>
                <dd className="num">{fmt(res.down.actualSpacing, 2)} ม.</dd>
              </dl>
              <p className="note">วางตัวนำลงดินที่มุมอาคารก่อน แล้วเฉลี่ยรอบอาคาร อย่างน้อย 2 เส้น</p>
            </div>
          </>
        );
      case 3:
        return (
          <>
            <span className="label">ความยาว l ตามแนวตัวนำ จากจุดพิจารณาถึงจุดต่อประสานศักย์ที่ใกล้ที่สุด</span>
            <NumField value={s.sepLength} onChange={(v) => up({ sepLength: v })} unit="ม." label="ความยาว l" />
            <span className="label">ฉนวนระหว่างตัวนำกับสิ่งของ</span>
            <Chips
              value={s.medium}
              options={[
                { v: "air" as Medium, label: "อากาศ (km = 1)" },
                { v: "solid" as Medium, label: "วัสดุแข็ง เช่น ผนัง (km = 0.5)" },
              ]}
              onChange={(v) => up({ medium: v })}
            />
            <span className="label">ความต้านทานจำเพาะของดิน ρ</span>
            <NumField value={s.rho} onChange={(v) => up({ rho: v })} unit="Ω·m" label="ความต้านทานจำเพาะของดิน" />
            <div className="out">
              <h3>ระยะแยก s = ki × kc × l / km</h3>
              <div className="big num">s = {fmt(res.sep.s, 2)} ม.</div>
              <p className="note num">
                ki = {res.sep.ki} · kc = {res.sep.kc} ({res.down.count} เส้น) · km = {res.sep.km} · l = {fmt(d.sepLength)} ม.
              </p>
            </div>
            <div className="out">
              <h3>รากสายดิน (ความยาวต่ำสุด l1 = {fmt(res.earth.l1, 1)} ม. **)</h3>
              <dl className="kv">
                <dt>Type A แนวนอน ต่อตัวนำลงดินแต่ละเส้น</dt>
                <dd className="num">≥ {fmt(res.earth.typeA.horizontal, 1)} ม.</dd>
                <dt>Type A แท่งดิ่ง ต่อตัวนำลงดินแต่ละเส้น</dt>
                <dd className="num">≥ {fmt(res.earth.typeA.vertical, 1)} ม.</dd>
                <dt>Type B วงแหวนรอบอาคาร (ยาว {fmt(res.earth.typeB.ringLength, 0)} ม.) รัศมีเทียบเท่า</dt>
                <dd className="num">{fmt(res.earth.typeB.re, 2)} ม.</dd>
              </dl>
              {res.earth.typeB.ok ? (
                <p className="note">วงแหวนมีรัศมีเทียบเท่าไม่น้อยกว่า l1 ใช้ได้โดยไม่ต้องต่อเพิ่ม</p>
              ) : (
                <div className="warn">
                  วงแหวนเล็กกว่า l1 ต้องต่อเพิ่มที่แต่ละจุดตัวนำลงดิน แนวนอน {fmt(res.earth.typeB.addHorizontal, 2)} ม. หรือแท่งดิ่ง{" "}
                  {fmt(res.earth.typeB.addVertical, 2)} ม.
                </div>
              )}
              <p className="note">** l1 อ่านจากกราฟ Figure 3 เป็นค่าประมาณ แนะนำค่าความต้านทานดินไม่เกิน 10 Ω</p>
            </div>
          </>
        );
      case 4:
        return (
          <>
            <span className="label">ระบบไฟฟ้าที่ตู้เมน</span>
            <div className="chips">
              <Seg
                value={s.phases}
                options={[
                  { v: "3P", label: "3 เฟส 4 สาย" },
                  { v: "1P", label: "1 เฟส 2 สาย" },
                ]}
                onChange={(v) => up({ phases: v })}
              />
              <Seg
                value={s.earthingSys}
                options={[
                  { v: "TN", label: "TN-C-S" },
                  { v: "TT", label: "TT" },
                ]}
                onChange={(v) => up({ earthingSys: v })}
              />
            </div>
            <div className="out">
              <h3>SPD Type 1 ที่ตู้เมน (Class {res.cls})</h3>
              <div className="big num">{fmt(res.spd.type1.iimpPerPole, 2)} kA / ขั้ว</div>
              <dl className="kv" style={{ marginTop: 8 }}>
                <dt>การต่อ</dt>
                <dd>{res.spd.type1.poles}</dd>
                {res.spd.type1.iimpNPe !== null && (
                  <>
                    <dt>ตัวป้องกัน N–PE</dt>
                    <dd className="num">{fmt(res.spd.type1.iimpNPe)} kA</dd>
                  </>
                )}
                <dt>รูปคลื่น</dt>
                <dd>10/350 μs</dd>
              </dl>
              <p className="note">คิดแบบง่าย: กระแสฟ้าผ่า 50% ไหลเข้าระบบบริการ และให้สายไฟฟ้ารับทั้งหมด (ค่าปลอดภัย)</p>
            </div>
            <div className="out">
              <h3>SPD Type 2 ที่ตู้ย่อย</h3>
              <dl className="kv">
                <dt>In (8/20 μs)</dt>
                <dd className="num">{res.spd.type2.inKa} kA</dd>
                <dt>Up ไม่เกิน</dt>
                <dd className="num">{fmt(res.spd.type2.upKv, 1)} kV</dd>
              </dl>
              <p className="note">ถ้าอุปกรณ์อยู่ห่างตู้เกิน 10 ม. หรือไวต่อแรงดันเกิน ให้เพิ่ม Type 3 ใกล้อุปกรณ์</p>
            </div>
          </>
        );
    }
    return null;
  };

  const footCredit = PAGE_URL ? (
    <a href={PAGE_URL} target="_blank" rel="noopener noreferrer">
      ElectricalEngineerNo.1
    </a>
  ) : (
    <b>ElectricalEngineerNo.1</b>
  );

  const allDone = s.done.every(Boolean);
  const remaining = s.done.map((x, i) => (x ? 0 : i + 1)).filter(Boolean);
  const remainText = `เหลือขั้น ${remaining.join(", ")}`;
  const firstUndone = s.done.findIndex((x) => !x);
  // ขั้นที่แสดงตรงกลาง: 0–4 หรือ 5 = สรุปผล (เปิดได้เมื่อยืนยันครบ 5 ขั้น)
  const view = s.open >= 5 ? (allDone ? 5 : Math.max(0, firstUndone)) : s.open;
  const openSummary = () => {
    if (!allDone) {
      flash(`ยืนยันให้ครบก่อน ${remainText}`);
      return;
    }
    up({ open: 5 });
    toTop();
  };
  const R1base = risk.levels[0].R1;
  const R1prot = risk.levels.find((l) => l.level === res.cls)!.R1;

  const nav = (
    <nav className="nav" aria-label="ขั้นตอน">
      <div className="nav-brand">
        <Logo />
        <span className="nav-name">Lightning Risk &amp; Design</span>
      </div>
      <ul className="nav-list">
        {titles.map((t, i) => (
          <li key={i}>
            <button
              type="button"
              className={"nav-item" + (view === i ? " on" : "")}
              aria-current={view === i ? "step" : undefined}
              onClick={() => goto(i)}
              title={t}
            >
              <span className="nav-ico">
                {STEP_ICONS[i]}
                {s.done[i] && (
                  <span className="nav-tick">
                    <Tick />
                  </span>
                )}
              </span>
              <span className="nav-label">
                {i + 1}. {t}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <button type="button" className={"btn big nav-cta" + (allDone ? "" : " dim")} onClick={openSummary} aria-disabled={!allDone} title="สรุปผล">
        <span className="nav-cta-ico">
          <IcoSummary />
        </span>
        <span className="nav-cta-label">สรุปผล</span>
      </button>
      {!allDone && <p className="nav-remain">{remainText}</p>}
      <button type="button" className="nav-item theme" onClick={toggleTheme} title={theme === "dark" ? "พื้นขาว" : "พื้นดำ"}>
        <span className="nav-ico">{theme === "dark" ? <IcoSun /> : <IcoMoon />}</span>
        <span className="nav-label">{theme === "dark" ? "พื้นขาว" : "พื้นดำ"}</span>
      </button>
    </nav>
  );

  const summaryView = (
    <div id="summary" className="summary">
      <div className="head">
        <div>
          <p className="lead">
            {PRESETS[r.type].label} {fmt(r.L)} × {fmt(r.W)} × {fmt(r.H)} ม.
          </p>
        </div>
        <span className="tag">Class {res.cls}</span>
      </div>
      <div className="rows">
        <div className="cell">
          <span>R1 ไม่ติดตั้ง / ติดตั้ง Class {res.cls}</span>
          <b className="num">
            {sci(R1base)} / {sci(R1prot)}
          </b>
        </div>
        <div className="cell">
          <span>ผลประเมิน</span>
          <b>{reqText}</b>
        </div>
        <div className="cell">
          <span>ทรงกลมกลิ้ง / ตาข่าย</span>
          <b className="num">
            r {res.air.sphereR} ม. / {res.air.mesh}×{res.air.mesh} ม.
          </b>
        </div>
        <div className="cell">
          <span>มุมป้องกัน (หัวล่อฟ้า {fmt(d.rodHeight)} ม.)</span>
          <b className="num">{res.air.angle === null ? "ใช้ไม่ได้" : fmt(res.air.angle, 0) + "°"}</b>
        </div>
        <div className="cell">
          <span>ตัวนำลงดิน</span>
          <b className="num">
            {res.down.count} เส้น ห่างไม่เกิน {res.down.spacing} ม.
          </b>
        </div>
        <div className="cell">
          <span>ระยะแยก s</span>
          <b className="num">{fmt(res.sep.s, 2)} ม.</b>
        </div>
        <div className="cell">
          <span>รากสายดิน l1</span>
          <b className="num">{fmt(res.earth.l1, 1)} ม.</b>
        </div>
        <div className="cell">
          <span>SPD Type 1 / Type 2</span>
          <b className="num">
            {fmt(res.spd.type1.iimpPerPole, 2)} kA/ขั้ว / In {res.spd.type2.inKa} kA
          </b>
        </div>
      </div>
      <div className="btnrow">
        <button type="button" className="btn" onClick={copyText}>
          คัดลอกผล
        </button>
        <button type="button" className="btn ghost" onClick={shareLink}>
          แชร์ลิงก์
        </button>
        <button type="button" className="btn ghost" onClick={() => window.print()}>
          พิมพ์สรุป
        </button>
        <button type="button" className="btn ghost" onClick={reset}>
          เริ่มใหม่
        </button>
      </div>
      <p className="note">ผลเบื้องต้นตาม วสท. 2565 / IEC 62305 ต้องให้วิศวกรตรวจสอบกับต้นฉบับมาตรฐานก่อนใช้งานจริง</p>
    </div>
  );

  const foot = (
    <footer className="foot">
      <p>แจกฟรีโดย {footCredit}</p>
      <p>ผลคำนวณเบื้องต้นตาม วสท. 2565 / IEC 62305 ไม่ใช่รายงานยื่นขออนุญาต ค่าที่กรอกเก็บไว้ในเครื่องของคุณเท่านั้น</p>
    </footer>
  );

  return (
    <>
      <div className="page">
        {nav}

        <main className="center">
          <header className="head-bar">
            <div className="head-brand">
              <Logo />
              <span>Lightning Risk &amp; Design</span>
              <button type="button" className="icon-btn" onClick={toggleTheme} aria-label={theme === "dark" ? "พื้นขาว" : "พื้นดำ"}>
                {theme === "dark" ? <IcoSun /> : <IcoMoon />}
              </button>
            </div>
            <div className="head-title">
              <h1>{view === 5 ? "สรุปผล" : titles[view]}</h1>
              <p>{view === 5 ? "ทั้ง 5 ขั้น ตาม วสท. 2565 / IEC 62305" : `ขั้นที่ ${view + 1} จาก 5 · ประเมินความเสี่ยงและออกแบบระบบป้องกันฟ้าผ่า`}</p>
            </div>
            <div className="strip">
              <span className="strip-r1 num">
                R1 <b>{sci(R1base)}</b>
              </span>
              <span className="tag">Class {res.cls}</span>
              <div className="strip-gauge">
                <Gauge res={res} compact />
              </div>
            </div>
          </header>

          <div className="content">
            {view === 5 ? (
              summaryView
            ) : (
              <section className="stepbody" key={view}>
                {stepBody(view)}
                <div className="actions">
                  {s.done[view] && <span className="done-note">ยืนยันแล้ว</span>}
                  <button type="button" className="btn" onClick={() => next(view)}>
                    {view < 4 ? "ถัดไป" : "ดูสรุป"}
                  </button>
                </div>
              </section>
            )}
          </div>
          <div className="foot-inline">{foot}</div>
        </main>

        <aside className="side">
          <div className="box">
            <h4>ความเสี่ยงต่อชีวิต R1</h4>
            <div className="box-row">
              <span className="tag">Class {res.cls}</span>
              <span>{reqText}</span>
            </div>
            <Gauge res={res} />
          </div>
          <div className="box sketch">
            <h4>ภาพด้านข้างอาคาร</h4>
            <Sketch L={r.L} H={r.H} h={d.rodHeight} cls={res.cls} nDown={Math.max(2, Math.ceil(res.down.count / 2))} angle={res.air.angle} />
            <p className="cap">
              เส้นประสีฟ้า = ทรงกลมกลิ้ง r {res.air.sphereR} ม. · กรวยจาง = มุมป้องกันที่ระดับหลังคา · เส้นแนวดิ่ง = ตัวนำลงดินด้านนี้
            </p>
          </div>
          {foot}
        </aside>

        {/* มือถือ: แถบล่าง 5 ขั้น + ปุ่มกลมสรุปผล */}
        <nav className="tabbar" aria-label="ขั้นตอน">
          {titles.map((t, i) => (
            <button key={i} type="button" className={"tab" + (view === i ? " on" : "")} onClick={() => goto(i)} aria-label={`${i + 1}. ${t}`}>
              {STEP_ICONS[i]}
              {s.done[i] && (
                <span className="nav-tick">
                  <Tick />
                </span>
              )}
            </button>
          ))}
        </nav>
        <button type="button" className={"fab" + (allDone ? "" : " dim") + (view === 5 ? " on" : "")} onClick={openSummary} aria-label="สรุปผล" aria-disabled={!allDone}>
          <IcoSummary />
        </button>

        {toast && <div className="toast">{toast}</div>}
      </div>

      {/* หน้าพิมพ์ A4 */}
      <div className="sheet">
        <h1>Lightning Risk &amp; Design</h1>
        <div className="sub">ผลคำนวณเบื้องต้น ระบบป้องกันฟ้าผ่า ตาม วสท. 2565 / IEC 62305 · พิมพ์ {new Date().toLocaleDateString("th-TH")}</div>
        <h2>1. ข้อมูลอาคารและความเสี่ยง</h2>
        <table>
          <tbody>
            <tr><td>ประเภทอาคาร</td><td>{PRESETS[r.type].label}</td></tr>
            <tr><td>ขนาด ยาว × กว้าง × สูง</td><td>{fmt(r.L)} × {fmt(r.W)} × {fmt(r.H)} ม.</td></tr>
            <tr><td>Ng / สภาพรอบอาคาร</td><td>{fmt(risk.Ng)} ครั้ง/กม.²/ปี / {SURR_OPTIONS.find((o) => o.v === r.surroundings)!.label}</td></tr>
            <tr><td>สายที่เข้าอาคาร</td><td>
              {[r.power.present ? `ไฟฟ้า ${r.power.install === "overhead" ? "บนอากาศ" : "ฝังดิน"} ${fmt(r.power.length)} ม.` : "",
                r.telecom.present ? `สื่อสาร ${r.telecom.install === "overhead" ? "บนอากาศ" : "ฝังดิน"} ${fmt(r.telecom.length)} ม.` : ""]
                .filter(Boolean).join(" · ") || "ไม่มี"}
            </td></tr>
            <tr><td>AD / ND / NL</td><td>{fmt(risk.AD, 0)} ม.² / {fmt(risk.ND, 4)} / {fmt(risk.NL, 3)} ครั้ง/ปี</td></tr>
            {risk.levels.map((l) => (
              <tr key={l.level}><td>R1 {LEVEL_LABEL[l.level]}</td><td>{sci(l.R1)} {l.pass ? "ผ่าน" : "ไม่ผ่าน"}</td></tr>
            ))}
            <tr><td>ผลประเมิน (เกณฑ์ 1 × 10⁻⁵)</td><td>{reqText}</td></tr>
          </tbody>
        </table>
        <h2>2. ระบบป้องกันภายนอก Class {res.cls} ({clsNote})</h2>
        <table>
          <tbody>
            <tr><td>รัศมีทรงกลมกลิ้ง / ขนาดตาข่าย</td><td>{res.air.sphereR} ม. / {res.air.mesh} × {res.air.mesh} ม.</td></tr>
            <tr><td>มุมป้องกัน หัวล่อฟ้าสูง {fmt(d.rodHeight)} ม.</td><td>{res.air.angle === null ? "ใช้ไม่ได้" : fmt(res.air.angle, 0) + "° (ค่าประมาณ)"}</td></tr>
            <tr><td>ตัวนำลงดิน</td><td>{res.down.count} เส้น ห่างไม่เกิน {res.down.spacing} ม. (เส้นรอบรูป {fmt(res.down.perimeter, 1)} ม.)</td></tr>
            <tr><td>ระยะแยก s (ki {res.sep.ki}, kc {res.sep.kc}, km {res.sep.km}, l {fmt(d.sepLength)} ม.)</td><td>{fmt(res.sep.s, 2)} ม.</td></tr>
            <tr><td>รากสายดิน l1 (ρ {fmt(d.rho)} Ω·m)</td><td>{fmt(res.earth.l1, 1)} ม. (ค่าประมาณ)</td></tr>
            <tr><td>Type B วงแหวน รัศมีเทียบเท่า</td><td>{fmt(res.earth.typeB.re, 2)} ม. {res.earth.typeB.ok ? "ใช้ได้" : `ต่อเพิ่ม ${fmt(res.earth.typeB.addHorizontal, 2)} ม./จุด`}</td></tr>
          </tbody>
        </table>
        <h2>3. SPD</h2>
        <table>
          <tbody>
            <tr><td>Type 1 ที่ตู้เมน ({s.phases === "3P" ? "3 เฟส" : "1 เฟส"} {s.earthingSys === "TN" ? "TN-C-S" : "TT"}, {res.spd.type1.poles})</td><td>Iimp {fmt(res.spd.type1.iimpPerPole, 2)} kA/ขั้ว{res.spd.type1.iimpNPe ? `, N–PE ${fmt(res.spd.type1.iimpNPe)} kA` : ""}</td></tr>
            <tr><td>Type 2 ที่ตู้ย่อย</td><td>In {res.spd.type2.inKa} kA, Up ≤ {fmt(res.spd.type2.upKv, 1)} kV</td></tr>
          </tbody>
        </table>
        <div className="disc">
          ผลนี้เป็นการคำนวณเบื้องต้น ไม่ใช่รายงานยื่นขออนุญาต ต้องให้วิศวกรตรวจสอบกับมาตรฐาน วสท. 2565 และ IEC 62305 ฉบับเต็มก่อนใช้งานจริง ·
          แจกฟรีโดย ElectricalEngineerNo.1
        </div>
      </div>
    </>
  );
}
