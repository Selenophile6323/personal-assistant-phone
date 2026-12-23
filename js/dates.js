// Small date helpers. A day is always text like "2026-12-22", which sorts and compares correctly.

const DAY_MS = 86400000;
export const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September",
  "October", "November", "December"];

// Working in UTC means daylight saving never shifts a day by an hour.
const utc = (day) => { const [y, m, d] = day.split("-").map(Number); return Date.UTC(y, m - 1, d); };
const pad = (n) => String(n).padStart(2, "0");

export const makeDay = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
export const addDays = (day, n) => new Date(utc(day) + n * DAY_MS).toISOString().slice(0, 10);
export const daysBetween = (from, to) => Math.round((utc(to) - utc(from)) / DAY_MS);
export const weekday = (day) => (new Date(utc(day)).getUTCDay() + 6) % 7;      // Monday is 0
export const mondayOf = (day) => addDays(day, -weekday(day));
export const lastOfMonth = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();

/** The same day number n months later (or the month's last day if it is shorter). */
export function addMonths(day, n) {
  const [y, m, d] = day.split("-").map(Number);
  const total = m - 1 + n;
  const year = y + Math.floor(total / 12);
  const month = ((total % 12) + 12) % 12 + 1;
  return makeDay(year, month, Math.min(d, lastOfMonth(year, month)));
}

export const dayNumber = (day) => Number(day.slice(8));
export const monthName = (day) => MONTHS[Number(day.slice(5, 7)) - 1];
export const longDay = (day) => `${DAY_NAMES[weekday(day)]}, ${monthName(day)} ${dayNumber(day)}`;
export const shortDay = (day) => `${DAY_NAMES[weekday(day)].slice(0, 3)} ${monthName(day).slice(0, 3)} ${dayNumber(day)}`;
export const monthYear = (day) => `${monthName(day)} ${day.slice(0, 4)}`;
export const shortMonth = (day) => `${monthName(day).slice(0, 3)} ${day.slice(0, 4)}`;

/** Today's date and minute of the day in the chosen time zone. */
export function nowIn(timezone, at = new Date()) {
  const read = (tz) => Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
    timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(at).map((p) => [p.type, p.value]));
  let p;
  try { p = read(timezone); } catch { p = read(undefined); }
  return { day: `${p.year}-${p.month}-${p.day}`, minute: Number(p.hour) * 60 + Number(p.minute) };
}

/** Like nowIn, but before 4 AM still counts as the night before. */
export function planNow(timezone, at) {
  const n = nowIn(timezone, at);
  return n.minute < 240 ? { day: addDays(n.day, -1), minute: n.minute + 1440 } : n;
}
