import test from "node:test";
import assert from "node:assert/strict";
import { fmt, planDay, planWeek } from "../js/planner.js";
import { sampleRecords } from "../js/sample.js";

const s = sampleRecords("2026-12-17");
const cfg = (overrides = {}) => ({ settings: s["kv/settings"], names: s["kv/names"], day_job_hours: s["kv/day_job_hours"], usual_week: s["kv/usual_week"], overrides });
const MONDAY = "2026-12-14";

test("a weekday without a shift has live class and full sleep", () => {
  const p = planDay(MONDAY, cfg());
  assert.equal(fmt(p.wake), "6:30 AM");
  assert.ok(p.blocks.some((b) => b.kind === "class"));
  assert.equal(p.sleep, 450);
});
test("a shift day misses class and gets a recording later", () => {
  const week = planWeek(MONDAY, cfg());
  assert.ok(week[2].missesClass);
  assert.ok(week.slice(3).some((p) => p.blocks.some((b) => b.kind === "recording" && b.label.includes("Wednesday"))));
});
test("a one-off change is used", () => {
  const p = planDay(MONDAY, cfg({ [MONDAY]: { day_job: false, shift: ["10:00", "18:00"] } }));
  assert.ok(p.edited && p.blocks.some((b) => b.kind === "shift") && !p.blocks.some((b) => b.kind === "day_job"));
});
test("a Friday shift means a later bedtime before the weekend", () => {
  assert.equal(fmt(planDay("2026-12-18", cfg()).bed), "12:00 AM");
});
