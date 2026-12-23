import test from "node:test";
import assert from "node:assert/strict";
import { billDates, grossPerMonth, paydays, payoff } from "../js/money.js";

test("a two-card payoff matches the laptop app", () => {
  const r = payoff([{ name: "Big", balance: 4000, apr: 21.99 }, { name: "Small", balance: 350, apr: 21.99 }], 726.85);
  assert.equal(r.months, 7);
  assert.ok(Math.abs(r.totalInterest - 301.21) < 0.05);
});
test("a payment below the interest never finishes", () => {
  assert.equal(payoff([{ name: "A", balance: 10000, apr: 24 }], 150).finished, false);
});
test("gross pay per month", () => assert.equal(grossPerMonth(20, 40), 3466.67));
test("paydays from two jobs alternate", () => {
  const jobs = [{ source: "A", first_payday: "2026-12-04", every_days: 14 }, { source: "B", first_payday: "2026-12-11", every_days: 14 }];
  assert.deepEqual(paydays(jobs, "2026-12-15", 3).map((p) => p.date + p.from), ["2026-12-18A", "2026-12-25B", "2027-01-01A"]);
});
test("a bill due on the 31st moves to the end of a short month", () => {
  assert.deepEqual(billDates([{ bill: "Rent", amount: 1, due_day: 31 }], "2027-02-01", 27).map((b) => b.date), ["2027-02-28"]);
});
