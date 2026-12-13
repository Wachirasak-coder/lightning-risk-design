// สูตรคำนวณทั้งหมดของ Lightning Risk & Design
// อ้างอิง IEC 62305-2:2010 (ประเมินความเสี่ยง) และ IEC 62305-3:2010 (ออกแบบระบบป้องกันภายนอก)
// ซึ่งมาตรฐานการป้องกันฟ้าผ่าของ วสท. (พ.ศ. 2565) ใช้ค่าชุดเดียวกัน
// ผลเป็นการคำนวณเบื้องต้น ต้องให้วิศวกรตรวจสอบกับต้นฉบับมาตรฐานทุกครั้ง

/* =========================================================
 * ชนิดข้อมูล
 * ========================================================= */

export type LpsClass = "I" | "II" | "III" | "IV";
export type Level = "none" | LpsClass;
export const CLASSES: LpsClass[] = ["I", "II", "III", "IV"];
/** ลำดับที่แอปลองไล่ ตั้งแต่ไม่ติดตั้งจนถึง Class I */
export const LEVEL_ORDER: Level[] = ["none", "IV", "III", "II", "I"];

export type Surroundings = "higher" | "similar" | "isolated" | "hilltop";
export type LineInstall = "overhead" | "buried";
export type BuildingType =
  | "house"
  | "office"
  | "factory"
  | "school"
  | "hotel"
  | "public"
  | "hospital"
  | "explosive";

export interface LineInput {
  present: boolean;
  install: LineInstall;
  length: number; // ม.
}

/** ค่าตัวคูณที่ตั้งจากประเภทอาคาร (แก้ได้ใน "ตั้งค่าเพิ่มเติม") */
export interface RiskFactors {
  rt: number; // ชนิดพื้นผิว (Table C.3)
  rp: number; // มาตรการลดผลของไฟไหม้ (Table C.4)
  rf: number; // ความเสี่ยงไฟไหม้ (Table C.5)
  hz: number; // อันตรายพิเศษ / ความตื่นตระหนก (Table C.6)
  LT: number; // ความสูญเสียจากแรงดันสัมผัส/ช่วงก้าว (Table C.2)
  LF: number; // ความสูญเสียจากความเสียหายทางกายภาพ (Table C.2)
  LO: number; // ความสูญเสียจากระบบภายในล้มเหลว (ใช้เฉพาะโรงพยาบาล/เสี่ยงระเบิด)
  tz: number; // ชั่วโมงที่มีคนอยู่ต่อปี
  uw: number; // แรงดันทนอิมพัลส์ของอุปกรณ์ (kV)
}

export interface RiskInput {
  type: BuildingType;
  L: number; // ยาว ม.
  W: number; // กว้าง ม.
  H: number; // สูง ม.
  ngMode: "td" | "ng";
  td: number; // วันฟ้าคะนองต่อปี
  ng: number; // ครั้ง/กม.²/ปี (ใช้เมื่อ ngMode = "ng")
  surroundings: Surroundings;
  power: LineInput;
  telecom: LineInput;
  factors: RiskFactors;
}

/* =========================================================
 * ตารางค่าคงที่
 * ========================================================= */

/** CD ตามสภาพรอบอาคาร (Table A.1) */
export const CD: Record<Surroundings, number> = {
  higher: 0.25,
  similar: 0.5,
  isolated: 1,
  hilltop: 2,
};

/** CE ของสายที่เข้าอาคาร (Table A.4) เดาจากสภาพรอบอาคาร: ล้อมด้วยอาคารสูง = เมือง, สูงเท่ากัน = ชานเมือง, โดดเดี่ยว = ชนบท */
export const CE: Record<Surroundings, number> = {
  higher: 0.1,
  similar: 0.5,
  isolated: 1,
  hilltop: 1,
};

/** CI ตามการติดตั้งสาย (Table A.2) */
export const CI: Record<LineInstall, number> = { overhead: 1, buried: 0.5 };

/** PB ความน่าจะเป็นที่เกิดความเสียหายทางกายภาพ (Table B.2) */
export const PB: Record<Level, number> = { none: 1, IV: 0.2, III: 0.1, II: 0.05, I: 0.02 };

/** PEB ของ SPD ที่จุดเข้าอาคาร (Table B.7) และ PSPD ของ SPD แบบประสานกัน (Table B.3) */
export const PEB: Record<Level, number> = { none: 1, IV: 0.05, III: 0.05, II: 0.02, I: 0.01 };
export const PSPD: Record<Level, number> = { none: 1, IV: 0.05, III: 0.05, II: 0.02, I: 0.01 };

/** ค่าความเสี่ยงที่ยอมรับได้ต่อการสูญเสียชีวิต (Table 4) */
export const RT = 1e-5;

/** PLI ตามแรงดันทนอิมพัลส์ (Table B.9) */
const PLI_POWER: [number, number][] = [
  [1, 1],
  [1.5, 0.6],
  [2.5, 0.3],
  [4, 0.16],
  [6, 0.1],
];
const PLI_TELE: [number, number][] = [
  [1, 1],
  [1.5, 0.5],
  [2.5, 0.2],
  [4, 0.08],
  [6, 0.04],
];
function pli(table: [number, number][], uw: number): number {
  // ใช้ค่าของแถวที่ uw ไม่เกิน (ค่าปลอดภัย)
  let v = table[0][1];
  for (const [u, p] of table) if (uw >= u) v = p;
  return v;
}

export interface BuildingPreset {
  label: string;
  note: string;
  factors: RiskFactors;
  /** นับ RC RM RW RZ ด้วย (ระบบภายในล้มเหลวเป็นอันตรายต่อชีวิต) */
  internalRisk: boolean;
}

const base = { LT: 1e-2, tz: 8760, uw: 2.5, LO: 0 };

export const PRESETS: Record<BuildingType, BuildingPreset> = {
  house: {
    label: "บ้านพักอาศัย",
    note: "พื้นกระเบื้อง มีถังดับเพลิง ไฟไหม้ปกติ",
    internalRisk: false,
    factors: { ...base, rt: 1e-3, rp: 0.5, rf: 1e-2, hz: 1, LF: 1e-2 },
  },
  office: {
    label: "สำนักงาน / อาคารพาณิชย์",
    note: "พื้นกระเบื้อง มีถังดับเพลิง คนไม่เกิน 100 คน",
    internalRisk: false,
    factors: { ...base, rt: 1e-3, rp: 0.5, rf: 1e-2, hz: 2, LF: 2e-2 },
  },
  factory: {
    label: "โรงงาน / โกดัง",
    note: "พื้นคอนกรีต มีถังดับเพลิง ไฟไหม้ปกติ",
    internalRisk: false,
    factors: { ...base, rt: 1e-2, rp: 0.5, rf: 1e-2, hz: 2, LF: 2e-2 },
  },
  school: {
    label: "โรงเรียน / มหาวิทยาลัย",
    note: "คน 100–1,000 คน อพยพยากปานกลาง",
    internalRisk: false,
    factors: { ...base, rt: 1e-3, rp: 0.5, rf: 1e-2, hz: 5, LF: 1e-1 },
  },
  hotel: {
    label: "โรงแรม / คอนโด",
    note: "มีระบบดับเพลิงอัตโนมัติ คนพักค้างคืน",
    internalRisk: false,
    factors: { ...base, rt: 1e-3, rp: 0.2, rf: 1e-2, hz: 5, LF: 1e-1 },
  },
  public: {
    label: "ห้าง / อาคารสาธารณะ",
    note: "คนเกิน 1,000 คน มีระบบดับเพลิงอัตโนมัติ",
    internalRisk: false,
    factors: { ...base, rt: 1e-3, rp: 0.2, rf: 1e-2, hz: 10, LF: 5e-2 },
  },
  hospital: {
    label: "โรงพยาบาล",
    note: "อพยพยาก และระบบไฟฟ้าล้มเหลวเป็นอันตรายต่อชีวิต",
    internalRisk: true,
    factors: { ...base, rt: 1e-3, rp: 0.2, rf: 1e-2, hz: 5, LF: 1e-1, LO: 1e-3 },
  },
  explosive: {
    label: "พื้นที่เสี่ยงระเบิด (น้ำมัน/ก๊าซ)",
    note: "Zone 1 / 21 และระบบภายในล้มเหลวเป็นอันตราย",
    internalRisk: true,
    factors: { ...base, rt: 1e-2, rp: 0.5, rf: 1e-1, hz: 1, LF: 1e-1, LO: 1e-1 },
  },
};

/* =========================================================
 * ส่วนที่ 1: ประเมินความเสี่ยง R1 (IEC 62305-2)
 * ========================================================= */

/** พื้นที่รับฟ้าผ่าของอาคารทรงสี่เหลี่ยม AD (A.2) ม.² */
export function collectionArea(L: number, W: number, H: number): number {
  return L * W + 2 * (3 * H) * (L + W) + Math.PI * (3 * H) ** 2;
}

/** พื้นที่รับฟ้าผ่าใกล้อาคาร AM (ระยะ 500 ม. รอบอาคาร) ม.² */
export function nearArea(L: number, W: number): number {
  return 2 * 500 * (L + W) + Math.PI * 500 ** 2;
}

/** Ng จากวันฟ้าคะนอง: Ng = 0.1 Td */
export function ngFromTd(td: number): number {
  return 0.1 * td;
}

export interface RiskComponents {
  RA: number;
  RB: number;
  RC: number;
  RM: number;
  RU: number;
  RV: number;
  RW: number;
  RZ: number;
}

export interface LevelRisk {
  level: Level;
  R1: number;
  comps: RiskComponents;
  pass: boolean;
}

export interface RiskResult {
  Ng: number;
  AD: number;
  ND: number;
  NM: number;
  NL: number; // รวมทุกสาย
  NI: number; // รวมทุกสาย
  internalRisk: boolean;
  levels: LevelRisk[]; // ไม่ติดตั้ง, IV, III, II, I
  /** Class ต่ำสุดที่ทำให้ R1 ≤ RT ("none" = ไม่ต้องติดตั้ง, null = แม้ Class I ก็ยังไม่ผ่าน) */
  required: Level | null;
}

export function assessRisk(inp: RiskInput): RiskResult {
  const f = inp.factors;
  const preset = PRESETS[inp.type];
  const internalRisk = preset.internalRisk;
  const Ng = inp.ngMode === "td" ? ngFromTd(inp.td) : inp.ng;
  const AD = collectionArea(inp.L, inp.W, inp.H);
  const ND = Ng * AD * CD[inp.surroundings] * 1e-6;
  const NM = Ng * nearArea(inp.L, inp.W) * 1e-6;

  const ce = CE[inp.surroundings];
  const lines = [
    { line: inp.power, pli: pli(PLI_POWER, f.uw) },
    { line: inp.telecom, pli: pli(PLI_TELE, f.uw) },
  ].filter((x) => x.line.present && x.line.length > 0);

  // NL, NI ของแต่ละสาย (A.4, A.5): AL = 40 LL, AI = 4000 LL, CT = 1 (แรงต่ำ)
  const lineN = lines.map(({ line, pli: p }) => {
    const NL = Ng * 40 * line.length * CI[line.install] * ce * 1 * 1e-6;
    const NI = Ng * 4000 * line.length * CI[line.install] * ce * 1 * 1e-6;
    return { NL, NI, pli: p };
  });

  const presence = f.tz / 8760;
  // ความสูญเสีย (Annex C) โซนเดียว คนทั้งหมดอยู่ในโซน
  const LA = f.rt * f.LT * presence;
  const LU = LA;
  const LB = f.rp * f.rf * f.hz * f.LF * presence;
  const LV = LB;
  const LO = internalRisk ? f.LO * presence : 0;

  // ตัวป้องกันการเหนี่ยวนำ: ไม่มีชีลด์ สายไม่มีการจัดแนว KS1=KS2=KS3=1, KS4 = 1/Uw
  const KS4 = 1 / f.uw;
  const PMS = Math.min(1, KS4 * KS4);

  const levels: LevelRisk[] = LEVEL_ORDER.map((level) => {
    const pb = PB[level];
    const peb = PEB[level];
    const pspd = PSPD[level];
    const PA = 1 * pb; // PTA = 1 (ไม่มีมาตรการป้องกันแรงดันสัมผัสเพิ่ม)
    const PC = pspd * 1; // CLD = 1
    const PM = pspd * PMS;

    let RU = 0,
      RV = 0,
      RW = 0,
      RZ = 0;
    for (const ln of lineN) {
      const PU = 1 * peb * 1 * 1; // PTU = 1, PLD = 1, CLD = 1
      const PV = peb * 1 * 1;
      const PW = pspd * 1 * 1;
      const PZ = pspd * ln.pli * 1;
      RU += ln.NL * PU * LU;
      RV += ln.NL * PV * LV;
      RW += ln.NL * PW * LO;
      RZ += ln.NI * PZ * LO;
    }
    const comps: RiskComponents = {
      RA: ND * PA * LA,
      RB: ND * pb * LB,
      RC: internalRisk ? ND * PC * LO : 0,
      RM: internalRisk ? NM * PM * LO : 0,
      RU,
      RV,
      RW: internalRisk ? RW : 0,
      RZ: internalRisk ? RZ : 0,
    };
    const R1 = Object.values(comps).reduce((a, b) => a + b, 0);
    return { level, R1, comps, pass: R1 <= RT };
  });

  const first = levels.find((l) => l.pass);
  return {
    Ng,
    AD,
    ND,
    NM,
    NL: lineN.reduce((a, b) => a + b.NL, 0),
    NI: lineN.reduce((a, b) => a + b.NI, 0),
    internalRisk,
    levels,
    required: first ? first.level : null,
  };
}

/* =========================================================
 * ส่วนที่ 2: ตัวนำล่อฟ้า (IEC 62305-3 Table 2, Figure 1)
 * ========================================================= */

export const SPHERE_R: Record<LpsClass, number> = { I: 20, II: 30, III: 45, IV: 60 };
export const MESH: Record<LpsClass, number> = { I: 5, II: 10, III: 15, IV: 20 };
export const DOWN_SPACING: Record<LpsClass, number> = { I: 10, II: 10, III: 15, IV: 20 };
/** กระแสฟ้าผ่าต่ำสุดที่ระบบดักได้ (IEC 62305-1 Table 5) kA */
export const I_MIN: Record<LpsClass, number> = { I: 3, II: 5, III: 10, IV: 16 };
/** กระแสฟ้าผ่าสูงสุดที่ใช้ออกแบบ (IEC 62305-1 Table 3) kA */
export const I_MAX: Record<LpsClass, number> = { I: 200, II: 150, III: 100, IV: 100 };

/** ระยะฟ้าผ่า r = 10 I^0.65 (ม.) */
export function strikeDistance(iKa: number): number {
  return 10 * Math.pow(iKa, 0.65);
}

/**
 * มุมป้องกัน α (องศา) ของหัวล่อฟ้าสูง h เหนือพื้นที่อ้างอิง
 * คิดแบบ "พื้นที่เท่ากัน" กับทรงกลมกลิ้ง ซึ่งเป็นที่มาของกราฟ Figure 1
 * ให้ค่าตรงกับกราฟประมาณ ±1° (เช่น Class I: 2 ม. ≈ 71°, 20 ม. ≈ 23°)
 * h ต่ำกว่า 2 ม. ใช้มุมเดียวกับ 2 ม.  และใช้ไม่ได้เมื่อ h > รัศมีทรงกลม (คืนค่า null)
 */
export function protectionAngle(cls: LpsClass, h: number): number | null {
  const r = SPHERE_R[cls];
  if (!(h > 0) || h > r) return null;
  const hh = Math.max(2, h);
  const d = Math.sqrt(hh * (2 * r - hh)); // รัศมีป้องกันที่พื้นตามทรงกลมกลิ้ง
  // พื้นที่ใต้ส่วนโค้งทรงกลม จาก x = 0 ถึง d
  const A = r * d - (d / 2) * Math.sqrt(r * r - d * d) - ((r * r) / 2) * Math.asin(d / r);
  const tanA = (2 * A) / (hh * hh);
  return (Math.atan(tanA) * 180) / Math.PI;
}

/** รัศมีป้องกันที่ระดับพื้นอ้างอิง ตามมุมป้องกัน */
export function angleRadius(cls: LpsClass, h: number): number | null {
  const a = protectionAngle(cls, h);
  return a === null ? null : h * Math.tan((a * Math.PI) / 180);
}

/** รัศมีป้องกันที่พื้นอ้างอิง ตามทรงกลมกลิ้ง (หัวล่อฟ้าเดี่ยว) */
export function sphereRadiusAtGround(cls: LpsClass, h: number): number {
  const r = SPHERE_R[cls];
  const hh = Math.min(h, r);
  return Math.sqrt(hh * (2 * r - hh));
}

/** ระยะล่วงล้ำของทรงกลมระหว่างหัวล่อฟ้าสองต้นที่ห่างกัน d: p = r − √(r² − (d/2)²) */
export function sphereSag(cls: LpsClass, spacing: number): number | null {
  const r = SPHERE_R[cls];
  const half = spacing / 2;
  if (half > r) return null;
  return r - Math.sqrt(r * r - half * half);
}

/* =========================================================
 * ส่วนที่ 3: ตัวนำลงดิน (Table 4)
 * ========================================================= */

export function downConductors(cls: LpsClass, L: number, W: number) {
  const perimeter = 2 * (L + W);
  const spacing = DOWN_SPACING[cls];
  const count = Math.max(2, Math.ceil(perimeter / spacing));
  return { perimeter, spacing, count, actualSpacing: perimeter / count };
}

/* =========================================================
 * ส่วนที่ 4: ระยะแยก s และรากสายดิน
 * ========================================================= */

export const KI: Record<LpsClass, number> = { I: 0.08, II: 0.06, III: 0.04, IV: 0.04 };
export type Medium = "air" | "solid";
export const KM: Record<Medium, number> = { air: 1, solid: 0.5 };

/** kc แบบง่าย (Table 12): 1 เส้น = 1, 2–3 เส้น = 0.66, ตั้งแต่ 4 เส้น = 0.44 */
export function kcSimple(nDown: number): number {
  if (nDown <= 1) return 1;
  if (nDown < 4) return 0.66;
  return 0.44;
}

/** s = ki × kc / km × l */
export function separationDistance(cls: LpsClass, nDown: number, medium: Medium, l: number) {
  const ki = KI[cls];
  const kc = kcSimple(nDown);
  const km = KM[medium];
  return { ki, kc, km, s: (ki * kc * l) / km };
}

/**
 * ความยาวต่ำสุดของรากสายดิน l1 (Figure 3) — ค่าประมาณจากกราฟ
 * Class III–IV: 5 ม. ทุกค่า ρ
 * Class II: 5 ม. ถึง ρ ≈ 800 Ω·m แล้วเพิ่มตาม l1 = 0.02ρ − 11
 * Class I : 5 ม. ถึง ρ ≈ 500 Ω·m แล้วเพิ่มตาม l1 = 0.03ρ − 10
 */
export function earthL1(cls: LpsClass, rho: number): number {
  if (cls === "I") return Math.max(5, 0.03 * rho - 10);
  if (cls === "II") return Math.max(5, 0.02 * rho - 11);
  return 5;
}

export function earthing(cls: LpsClass, rho: number, L: number, W: number, nDown: number) {
  const l1 = earthL1(cls, rho);
  // Type A: ต่อตัวนำลงดินแต่ละเส้น ใช้แนวนอน ≥ l1 หรือแนวดิ่ง ≥ 0.5 l1
  const typeA = { horizontal: l1, vertical: 0.5 * l1, rods: nDown };
  // Type B: วงแหวนรอบอาคาร รัศมีเทียบเท่า re = √(A/π) ต้อง ≥ l1
  const re = Math.sqrt((L * W) / Math.PI);
  const short = Math.max(0, l1 - re);
  const typeB = {
    re,
    ok: re >= l1,
    addHorizontal: short, // ต่อเพิ่มแนวนอนต่อจุด
    addVertical: short / 2, // หรือแท่งดิ่งต่อจุด
    ringLength: 2 * (L + W),
  };
  return { l1, typeA, typeB };
}

/* =========================================================
 * ส่วนที่ 5: SPD
 * ========================================================= */

export type Phases = "3P" | "1P";
export type Earthing = "TN" | "TT";

/**
 * SPD Type 1 ที่ตู้เมน คิดแบบง่าย: กระแสฟ้าผ่า 50% ไหลเข้าระบบบริการภายนอก
 * และให้สายไฟฟ้ารับทั้งหมด (ค่าปลอดภัย) แล้วแบ่งเท่ากันตามจำนวนตัวนำ
 * TN: 3 เฟส 4 ตัวนำ (L1 L2 L3 N) / 1 เฟส 2 ตัวนำ
 * TT: ต่อแบบ 3+1 / 1+1 ตัวป้องกัน N–PE ต้องรับ 50% ของกระแสทั้งหมด
 */
export function spdSelection(cls: LpsClass, phases: Phases, earthingSys: Earthing, uw: number) {
  const total = I_MAX[cls];
  const toServices = 0.5 * total;
  const conductors = phases === "3P" ? 4 : 2;
  const perPole = toServices / conductors;
  const nPe = earthingSys === "TT" ? toServices : null;
  return {
    type1: {
      iimpPerPole: perPole,
      iimpNPe: nPe,
      poles: phases === "3P" ? (earthingSys === "TT" ? "3+1" : "4 ขั้ว (3P+N)") : earthingSys === "TT" ? "1+1" : "2 ขั้ว (1P+N)",
    },
    type2: { inKa: 20, upKv: uw },
  };
}

/* =========================================================
 * รวมทุกขั้น
 * ========================================================= */

export interface DesignInput {
  rodHeight: number; // ความสูงหัวล่อฟ้าเหนือหลังคา ม.
  rho: number; // Ω·m
  phases: Phases;
  earthingSys: Earthing;
  sepLength: number; // l ม.
  medium: Medium;
  /** บังคับ Class เอง (null = ใช้ผลจากการประเมินความเสี่ยง) */
  classOverride: LpsClass | null;
}

export interface AllResults {
  risk: RiskResult;
  cls: LpsClass; // Class ที่ใช้ออกแบบ
  classSource: "risk" | "override" | "minimum";
  air: {
    sphereR: number;
    mesh: number;
    angle: number | null;
    angleRadius: number | null;
    sphereGroundRadius: number;
    iMin: number;
    strikeDist: number;
    maxAngleHeight: number;
  };
  down: ReturnType<typeof downConductors>;
  sep: ReturnType<typeof separationDistance>;
  earth: ReturnType<typeof earthing>;
  spd: ReturnType<typeof spdSelection>;
}

export function computeAll(r: RiskInput, d: DesignInput): AllResults {
  const risk = assessRisk(r);
  let cls: LpsClass;
  let classSource: AllResults["classSource"];
  if (d.classOverride) {
    cls = d.classOverride;
    classSource = "override";
  } else if (risk.required === null) {
    cls = "I";
    classSource = "risk";
  } else if (risk.required === "none") {
    // ไม่บังคับติดตั้ง แต่ถ้าจะติดตั้งให้ใช้ Class IV เป็นขั้นต่ำ
    cls = "IV";
    classSource = "minimum";
  } else {
    cls = risk.required;
    classSource = "risk";
  }
  const down = downConductors(cls, r.L, r.W);
  return {
    risk,
    cls,
    classSource,
    air: {
      sphereR: SPHERE_R[cls],
      mesh: MESH[cls],
      angle: protectionAngle(cls, d.rodHeight),
      angleRadius: angleRadius(cls, d.rodHeight),
      sphereGroundRadius: sphereRadiusAtGround(cls, d.rodHeight),
      iMin: I_MIN[cls],
      strikeDist: strikeDistance(I_MIN[cls]),
      maxAngleHeight: SPHERE_R[cls],
    },
    down,
    sep: separationDistance(cls, down.count, d.medium, d.sepLength),
    earth: earthing(cls, d.rho, r.L, r.W, down.count),
    spd: spdSelection(cls, d.phases, d.earthingSys, r.factors.uw),
  };
}

/* =========================================================
 * รูปแบบตัวเลข
 * ========================================================= */

export function fmt(n: number, digits = 2): string {
  if (!isFinite(n)) return "–";
  return n.toLocaleString("en-US", { maximumFractionDigits: digits, minimumFractionDigits: 0 });
}

/** แสดงค่าเล็กมากแบบ 3.2 × 10⁻⁵ */
export function sci(n: number): string {
  if (n === 0) return "0";
  if (!isFinite(n)) return "–";
  const e = Math.floor(Math.log10(Math.abs(n)));
  const m = n / Math.pow(10, e);
  const sup: Record<string, string> = { "-": "⁻", "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹" };
  const es = String(e).split("").map((c) => sup[c] ?? c).join("");
  return `${m.toFixed(1)} × 10${es}`;
}

export const LEVEL_LABEL: Record<Level, string> = {
  none: "ไม่ติดตั้ง",
  IV: "Class IV",
  III: "Class III",
  II: "Class II",
  I: "Class I",
};
