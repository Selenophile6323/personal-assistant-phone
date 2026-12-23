// Money maths: paydays, bills and the credit card payoff plan (core/money.py, in JavaScript).

import { addDays, lastOfMonth, makeDay } from "./dates.js";

export const cents = (x) => Number(x.toFixed(2));
export const sum = (list) => list.reduce((a, b) => a + b, 0);
export const dollars = (x) => (x < 0 ? "-$" : "$")
  + Math.abs(x).toLocaleString("en-CA", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const grossPerMonth = (hourly, hoursPerWeek) => cents(hourly * hoursPerWeek * 52 / 12);

/** The next paydays on or after `start`, from each job's first payday and pay cycle. */
export function paydays(income, start, count) {
  const out = [];
  for (const job of income) {
    const step = Math.max(1, Math.trunc(job.every_days || 14));
    let d = job.first_payday;
    while (d < start) d = addDays(d, step);
    for (let i = 0; i < count; i++) { out.push({ date: d, from: job.source }); d = addDays(d, step); }
  }
  return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)).slice(0, count);
}

/** Bills due between `start` and `start + days` (bills with no due day are skipped). */
export function billDates(bills, start, days) {
  const out = [], end = addDays(start, days);
  let [y, m] = start.split("-").map(Number);
  while (makeDay(y, m, 1) <= end) {
    for (const b of bills) {
      if (!b.due_day) continue;
      const date = makeDay(y, m, Math.min(Math.trunc(b.due_day), lastOfMonth(y, m)));
      if (start <= date && date <= end) out.push({ date, bill: b.bill, amount: b.amount });
    }
    m += 1;
    if (m > 12) { m = 1; y += 1; }
  }
  return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

/** A common Canadian card minimum: 3% of the balance, at least $10. */
export const guessMinimum = (balance) => cents(Math.min(balance, Math.max(10, balance * 0.03)));

/**
 * Simulate paying the cards down month by month. Each month interest is added, every card gets
 * its minimum, and what's left goes to one target card:
 *   avalanche: the highest interest rate first (saves the most money)
 *   snowball:  the smallest balance first (quick wins)
 */
export function payoff(cards, monthlyPayment, strategy = "avalanche", maxMonths = 600) {
  let open = cards.filter((c) => Number(c.balance) > 0).map((c) => ({
    name: c.name, balance: Number(c.balance), apr: Number(c.apr) / 100,
    min: Number(c.min_payment) || guessMinimum(Number(c.balance)),
  }));
  const rows = [];
  let interestTotal = 0, paidTotal = 0, month = 0;
  const result = (finished) => ({ months: month, totalInterest: cents(interestTotal), totalPaid: cents(paidTotal), rows, finished });

  while (open.length && month < maxMonths) {
    month += 1;
    for (const c of open) {
      c.interest = cents(c.balance * c.apr / 12);
      c.owed = c.balance + c.interest;
      c.pay = Math.min(c.owed, c.min);
    }
    let left = monthlyPayment - sum(open.map((c) => c.pay));
    const order = [...open].sort(strategy === "snowball"
      ? (a, b) => a.owed - b.owed || b.apr - a.apr
      : (a, b) => b.apr - a.apr || b.owed - a.owed);
    for (const c of order) {
      if (left <= 0) break;
      const extra = Math.min(left, c.owed - c.pay);
      c.pay += extra;
      left -= extra;
    }
    const monthInterest = sum(open.map((c) => c.interest));
    for (const c of open) {
      const end = cents(c.owed - c.pay);
      rows.push({ month, card: c.name, start: cents(c.balance), interest: c.interest, payment: cents(c.pay), end: Math.max(end, 0) });
      interestTotal += c.interest;
      paidTotal += c.pay;
      c.balance = end;
    }
    open = open.filter((c) => c.balance > 0.005);
    if (monthInterest >= monthlyPayment) return result(false);
  }
  return result(open.length === 0);
}
