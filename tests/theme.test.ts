// ทดสอบการเลือกโหมดขาว/ดำ  รัน: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveTheme, THEME_KEY } from "../lib/theme.ts";

test("ค่าที่ผู้ใช้เลือกไว้ชนะค่าของเครื่อง", () => {
  assert.equal(resolveTheme("dark", false), "dark");
  assert.equal(resolveTheme("light", true), "light");
});

test("ไม่ได้เลือกไว้ ตามเครื่อง", () => {
  assert.equal(resolveTheme(null, true), "dark");
  assert.equal(resolveTheme(null, false), "light");
});

test("ค่าแปลก ๆ ถือว่าไม่ได้เลือก", () => {
  assert.equal(resolveTheme("junk", true), "dark");
  assert.equal(resolveTheme("", false), "light");
});

test("คีย์แยกจากค่าที่กรอก", () => {
  assert.notEqual(THEME_KEY, "lightning-risk-design:v1");
});
