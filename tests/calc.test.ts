// ชุดทดสอบเทียบกับตัวเลขที่คิดมือ และค่าที่อ่านจากกราฟ IEC 62305-3  รัน: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  PRESETS,
  assessRisk,
  collectionArea,
  ngFromTd,
  protectionAngle,
  sphereRadiusAtGround,
  sphereSag,
  downConductors,
  separationDistance,
  kcSimple,
  earthL1,
  earthing,
  spdSelection,
  strikeDistance,
  computeAll,
  sci,
  type RiskInput,
  type DesignInput,
} from "../lib/calc.ts";

const near = (a: number, b: number, tol: number) =>
  assert.ok(Math.abs(a - b) <= tol, `ได้ ${a} ควรเป็น ${b} (±${tol})`);
const rel = (a: number, b: number, pct = 0.005) =>
  assert.ok(Math.abs(a - b) <= Math.abs(b) * pct, `ได้ ${a} ควรเป็น ${b} (±${pct * 100}%)`);

const office: RiskInput = {
  type: "office",
  L: 30,
  W: 20,
  H: 15,
  ngMode: "td",
  td: 80,
  ng: 0,
  surroundings: "similar",
  power: { present: true, install: "overhead", length: 1000 },
  telecom: { present: true, install: "overhead", length: 1000 },
  factors: { ...PRESETS.office.factors },
};

test("AD = LW + 6H(L+W) + π(3H)²", () => {
  // 600 + 90·50 + π·2025 = 600 + 4500 + 6361.73
  rel(collectionArea(30, 20, 15), 11461.73);
});

test("Ng = 0.1 Td", () => {
  near(ngFromTd(80), 8, 1e-9);
});

test("สำนักงานตัวอย่าง: ไม่ติดตั้งไม่ผ่าน และต้องใช้ Class IV", () => {
  const r = assessRisk(office);
  // ND = 8 × 11461.73 × 0.5 × 1e-6
  rel(r.ND, 0.0458469);
  // NL ต่อสาย = 8 × 40 × 1000 × 1 × 0.5 × 1e-6 = 0.16  สองสาย = 0.32
  rel(r.NL, 0.32);
  const none = r.levels[0];
  // LB = 0.5 × 0.01 × 2 × 0.02 = 2e-4, LA = 1e-3 × 1e-2 = 1e-5
  rel(none.comps.RA, 0.0458469 * 1e-5);
  rel(none.comps.RB, 0.0458469 * 2e-4);
  rel(none.comps.RU, 0.32 * 1e-5);
  rel(none.comps.RV, 0.32 * 2e-4);
  assert.equal(none.comps.RC, 0);
  rel(none.R1, 0.0458469 * (1e-5 + 2e-4) + 0.32 * (1e-5 + 2e-4)); // 7.68e-5
  assert.equal(none.pass, false);

  const iv = r.levels[1];
  assert.equal(iv.level, "IV");
  // PB 0.2, PEB 0.05
  rel(iv.R1, 0.0458469 * 0.2 * (1e-5 + 2e-4) + 0.32 * 0.05 * (1e-5 + 2e-4)); // 5.29e-6
  assert.equal(iv.pass, true);
  assert.equal(r.required, "IV");
});

test("อาคารเล็กในเมือง ไม่มีสายเข้า: ไม่ต้องติดตั้ง", () => {
  const r = assessRisk({
    ...office,
    type: "house",
    L: 10,
    W: 8,
    H: 7,
    td: 60,
    surroundings: "higher",
    power: { present: false, install: "buried", length: 0 },
    telecom: { present: false, install: "buried", length: 0 },
    factors: { ...PRESETS.house.factors },
  });
  assert.equal(r.required, "none");
});

test("โรงพยาบาลนับ RC RM RW RZ ด้วย", () => {
  const r = assessRisk({ ...office, type: "hospital", factors: { ...PRESETS.hospital.factors } });
  const none = r.levels[0];
  assert.ok(none.comps.RC > 0 && none.comps.RM > 0 && none.comps.RW > 0 && none.comps.RZ > 0);
  // RC = ND × PC × LO = ND × 1 × 1e-3
  rel(none.comps.RC, r.ND * 1e-3);
});

test("สายฝังดินลด NL ครึ่งหนึ่ง", () => {
  const a = assessRisk(office);
  const b = assessRisk({
    ...office,
    power: { ...office.power, install: "buried" },
    telecom: { ...office.telecom, install: "buried" },
  });
  rel(b.NL, a.NL / 2);
});

test("มุมป้องกันตรงกับกราฟ Figure 1 ภายใน ±1.5°", () => {
  // ค่าที่อ่านจากกราฟซึ่งอ้างกันทั่วไป: ที่ 2 ม. Class I ≈ 71°, II ≈ 74°, III ≈ 77°, IV ≈ 79° และทุก Class ≈ 23° ที่ความสูงเท่ารัศมีทรงกลม
  // (บางผู้ผลิตปัดค่า 2 ม. เป็น 70/72/76/79)
  near(protectionAngle("I", 2)!, 71, 1.5);
  near(protectionAngle("I", 20)!, 23, 1.5);
  near(protectionAngle("II", 2)!, 74, 1.5);
  near(protectionAngle("III", 2)!, 77, 1.5);
  near(protectionAngle("IV", 60)!, 23, 1.5);
  near(protectionAngle("IV", 2)!, 79, 1.5);
  // ต่ำกว่า 2 ม. ใช้ค่าเดียวกับ 2 ม.
  assert.equal(protectionAngle("I", 1), protectionAngle("I", 2));
  // สูงเกินรัศมีทรงกลม ใช้มุมป้องกันไม่ได้
  assert.equal(protectionAngle("I", 21), null);
  // มุมลดลงเมื่อสูงขึ้น
  assert.ok(protectionAngle("III", 10)! > protectionAngle("III", 30)!);
});

test("ทรงกลมกลิ้ง: รัศมีที่พื้นและระยะล่วงล้ำ", () => {
  // Class III r = 45, h = 5: √(5 × 85) = 20.62
  near(sphereRadiusAtGround("III", 5), 20.616, 0.01);
  // หัวล่อฟ้าห่าง 20 ม. Class I: 20 − √(400 − 100) = 2.68
  near(sphereSag("I", 20)!, 2.679, 0.01);
  assert.equal(sphereSag("I", 50), null);
});

test("ระยะฟ้าผ่า r = 10 I^0.65", () => {
  near(strikeDistance(3), 20.4, 0.1);
  near(strikeDistance(16), 60.6, 0.2);
});

test("ตัวนำลงดิน: เส้นรอบรูป 100 ม. Class III ระยะ 15 ม. → 7 เส้น", () => {
  const d = downConductors("III", 30, 20);
  assert.equal(d.perimeter, 100);
  assert.equal(d.count, 7);
  // อาคารเล็กต้องมีอย่างน้อย 2 เส้น
  assert.equal(downConductors("IV", 5, 4).count, 2);
});

test("ระยะแยก s = ki kc l / km", () => {
  assert.equal(kcSimple(1), 1);
  assert.equal(kcSimple(2), 0.66);
  assert.equal(kcSimple(3), 0.66);
  assert.equal(kcSimple(4), 0.44);
  // Class II, 6 เส้น, อากาศ, l = 20: 0.06 × 0.44 × 20 = 0.528
  near(separationDistance("II", 6, "air", 20).s, 0.528, 1e-9);
  // ในวัสดุแข็ง km = 0.5 → ระยะเป็นสองเท่า
  near(separationDistance("II", 6, "solid", 20).s, 1.056, 1e-9);
});

test("รากสายดิน l1 ตาม Class และ ρ", () => {
  assert.equal(earthL1("III", 3000), 5);
  assert.equal(earthL1("I", 300), 5);
  near(earthL1("I", 1000), 20, 1e-9);
  near(earthL1("II", 1000), 9, 1e-9);
  const e = earthing("I", 1000, 10, 8, 4);
  // re = √(80/π) = 5.05 < 20 → ต่อเพิ่ม 14.95 ม. แนวนอน หรือ 7.48 ม. แนวดิ่ง
  near(e.typeB.re, 5.046, 0.01);
  assert.equal(e.typeB.ok, false);
  near(e.typeB.addHorizontal, 14.954, 0.01);
  near(e.typeA.vertical, 10, 1e-9);
});

test("SPD Type 1: Iimp ต่อขั้ว 25 / 18.75 / 12.5 / 12.5 kA (TN 3 เฟส)", () => {
  near(spdSelection("I", "3P", "TN", 2.5).type1.iimpPerPole, 25, 1e-9);
  near(spdSelection("II", "3P", "TN", 2.5).type1.iimpPerPole, 18.75, 1e-9);
  near(spdSelection("III", "3P", "TN", 2.5).type1.iimpPerPole, 12.5, 1e-9);
  near(spdSelection("IV", "3P", "TN", 2.5).type1.iimpPerPole, 12.5, 1e-9);
  // 1 เฟส แบ่ง 2 ตัวนำ
  near(spdSelection("I", "1P", "TN", 2.5).type1.iimpPerPole, 50, 1e-9);
  // TT: N–PE รับ 50% ทั้งหมด
  near(spdSelection("I", "3P", "TT", 2.5).type1.iimpNPe!, 100, 1e-9);
  assert.equal(spdSelection("I", "3P", "TN", 2.5).type1.iimpNPe, null);
});

test("รวมทุกขั้น: ใช้ Class จากการประเมินความเสี่ยง หรือบังคับเอง", () => {
  const d: DesignInput = {
    rodHeight: 3,
    rho: 100,
    phases: "3P",
    earthingSys: "TN",
    sepLength: 15,
    medium: "air",
    classOverride: null,
  };
  const a = computeAll(office, d);
  assert.equal(a.cls, "IV");
  assert.equal(a.classSource, "risk");
  assert.equal(a.air.sphereR, 60);
  assert.equal(a.air.mesh, 20);
  assert.equal(a.down.count, 5);
  const b = computeAll(office, { ...d, classOverride: "II" });
  assert.equal(b.cls, "II");
  assert.equal(b.down.count, 10);
});

test("แสดงตัวเลขแบบวิทยาศาสตร์", () => {
  assert.equal(sci(7.68e-5), "7.7 × 10⁻⁵");
  assert.equal(sci(1e-5), "1.0 × 10⁻⁵");
});
