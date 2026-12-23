// Appointments: what's coming up, and the calendar file that sets a phone alert the day before.

import { addDays, daysBetween } from "./dates.js";
import { fmt, toMin, toHhmm } from "./planner.js";

export const when = (a) => (a.time ? fmt(toMin(a.time)) : "All day");

const order = (a) => `${a.day} ${a.time || ""}`;
export const upcoming = (appts, today) => appts.filter((a) => a.day >= today)
  .sort((a, b) => (order(a) < order(b) ? -1 : 1));
export const onDay = (appts, day) => upcoming(appts, day).filter((a) => a.day === day);

export function daysAway(a, today) {
  const n = daysBetween(today, a.day);
  return n === 0 ? "Today" : n === 1 ? "Tomorrow" : `In ${n} days`;
}

const esc = (t) => (t || "").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const flat = (day) => day.replaceAll("-", "");

/** Opened on a phone, this file adds the appointment to the calendar app, which sends the alert. */
export function toIcs(a, now = new Date()) {
  let dates, trigger;
  if (a.time) {
    const end = toMin(a.time) + 60;
    const endDay = end >= 1440 ? addDays(a.day, 1) : a.day;
    dates = [`DTSTART:${flat(a.day)}T${a.time.replace(":", "")}00`, `DTEND:${flat(endDay)}T${toHhmm(end).replace(":", "")}00`];
    trigger = "-P1D";        // 24 hours before it starts
  } else {
    dates = [`DTSTART;VALUE=DATE:${flat(a.day)}`, `DTEND;VALUE=DATE:${flat(addDays(a.day, 1))}`];
    trigger = "-PT15H";      // 9 AM the day before
  }
  const stamp = now.toISOString().replace(/[-:]|\.\d+/g, "");
  return [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Personal assistant//EN", "BEGIN:VEVENT",
    `UID:appt-${a.id}@personal-assistant`, `DTSTAMP:${stamp}`, ...dates, `SUMMARY:${esc(a.title)}`,
    ...(a.place ? [`LOCATION:${esc(a.place)}`] : []), ...(a.notes ? [`DESCRIPTION:${esc(a.notes)}`] : []),
    "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:Tomorrow: ${esc(a.title)}`, `TRIGGER:${trigger}`,
    "END:VALARM", "END:VEVENT", "END:VCALENDAR", "",
  ].join("\r\n");
}
