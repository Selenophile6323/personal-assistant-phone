import * as store from "../store.js";
import { addDays, dayNumber, longDay, mondayOf, monthName, planNow, shortDay } from "../dates.js";
import { daySpec, dur, fmt, planWeek, timeline, toHhmm, toMin } from "../planner.js";
import { blockRow, closeSheet, field, hours, html, icon, note, openSheet, options, ribbon, RIBBON_KEY, toast, toggle } from "../ui.js";

let offset = 0;       // weeks away from this week

export const title = () => "Schedule";
const today = () => planNow(store.get("settings").timezone);
const shown = () => addDays(mondayOf(today().day), offset * 7);
const times = (s) => `${fmt(s[0])} to ${fmt(s[1])}`;

function summary(p) {
  const names = store.get("names"), parts = [];
  if (p.spec.day_job) parts.push(names.day_job);
  if (Array.isArray(p.spec.shift)) parts.push(`${names.shift} ${times(p.spec.shift)}`);
  if (p.spec.shift === "tbd") parts.push(`${names.shift}, time needed`);
  return parts.join(", ") || "Day off";
}

export function render() {
  const monday = shown(), cfg = store.planConfig(), names = store.get("names");
  const week = planWeek(monday, cfg);
  const { day: now, minute } = today();
  const unknown = week.slice(5).filter((p) => p.spec.shift === "tbd");
  return html`
  <div class="weeknav"><button class="round" data-act="week" data-arg="-1" aria-label="Previous week">${icon("back")}</button>
    <b>Week of ${monthName(monday)} ${dayNumber(monday)}</b>
    <button class="round" data-act="week" data-arg="1" aria-label="Next week">${icon("next")}</button></div>
  ${offset !== 0 && html`<button class="btn quiet" data-act="week" data-arg="0">Back to this week</button>`}
  ${unknown.length > 0 && note("warn", html`This weekend's ${names.shift} times aren't in yet.`)}
  <button class="btn ${unknown.length ? "main" : ""}" data-act="weekend">Set weekend shifts</button>
  <section>
    <ul class="week">${week.map((p) => html`<li><button data-act="day" data-arg="${p.day}" class="${p.day === now ? "is-today" : ""}">
      <b>${shortDay(p.day)}${p.day === now && " (today)"}</b><span class="sum">${summary(p)}${p.edited && html` <em>(changed)</em>`}</span>
      ${ribbon(timeline(p), p.day === now ? minute : null)}
      <small>Up ${fmt(p.wake)}, bed ${fmt(p.bed)}, ${dur(p.sleep)} asleep${p.warnings.length > 0 && html`, <strong>check notes</strong>`}</small></button></li>`)}</ul>
    ${hours}${RIBBON_KEY}
    <p class="empty">Tap a day to see it in full or change it.</p>
  </section>`;
}

const planFor = (day) => planWeek(mondayOf(day), store.planConfig()).find((p) => p.day === day);

function daySheet(day) {
  const p = planFor(day);
  openSheet(longDay(day), html`
    ${p.warnings.map((w) => note("warn", w))}
    <ul class="rows">${timeline(p).map((b) => html`<li class="line">${blockRow(b, html`<span class="until">to ${fmt(b.end)}</span>`)}</li>`)}</ul>
    ${p.notes.map((n) => html`<p class="empty">${n}</p>`)}
    <button class="btn main" data-act="change-day" data-arg="${day}">Change this day</button>`);
}

function changeSheet(day) {
  const p = planFor(day), sp = p.spec, names = store.get("names");
  const shift = Array.isArray(sp.shift) ? sp.shift : [990, 1290];
  const mode = Array.isArray(sp.shift) ? "shift" : sp.shift === "tbd" ? "tbd" : "none";
  openSheet(`Change ${shortDay(day)}`, html`<form data-form="day"><input type="hidden" name="day" value="${day}">
    <p class="empty">Only this date changes. Your usual week is in Settings.</p>
    ${toggle("day_job", `Working ${names.day_job}`, sp.day_job)}
    <div class="two">${field("Starts", html`<input type="time" name="dj_start" required value="${toHhmm(sp.dj_start)}">`)}
      ${field("Ends", html`<input type="time" name="dj_end" required value="${toHhmm(sp.dj_end)}">`)}</div>
    ${field(names.shift, html`<select name="mode">${options([["none", "No shift"], ["shift", "Working a shift"], ["tbd", "Working, time not known yet"]], mode)}</select>`)}
    <div class="two">${field("Shift starts", html`<input type="time" name="start" required value="${toHhmm(shift[0])}">`)}
      ${field("Shift ends", html`<input type="time" name="end" required value="${toHhmm(shift[1])}">`)}</div>
    <p class="problem" role="alert"></p>
    <button class="btn main">Save this day</button>
    ${p.edited && html`<button type="button" class="btn quiet" data-act="usual" data-arg="${day}">Back to usual</button>`}</form>`);
}

function weekendSheet() {
  const cfg = store.planConfig(), monday = shown();
  openSheet("Weekend shifts", html`<form data-form="weekend">
    <p class="empty">Pick when each shift starts. The end is worked out from the length.</p>
    ${field("Shift length (hours)", html`<input type="number" name="length" inputmode="decimal" min="1" max="12" step="0.5" required value="${cfg.settings.weekend_shift_hours ?? 5}">`)}
    ${[5, 6].map((i) => {
      const day = addDays(monday, i), sh = daySpec(day, cfg).shift;
      return html`<fieldset><legend>${longDay(day)}</legend><input type="hidden" name="day${i}" value="${day}">
        ${toggle(`work${i}`, "Working", sh !== null)}
        ${field("Starts", html`<input type="time" name="start${i}" required value="${Array.isArray(sh) ? toHhmm(sh[0]) : "13:00"}">`)}</fieldset>`;
    })}
    <p class="problem" role="alert"></p><button class="btn main">Save weekend</button></form>`);
}

export const actions = {
  week: (n) => { offset = Number(n) ? offset + Number(n) : 0; },
  day: daySheet,
  "change-day": changeSheet,
  weekend: weekendSheet,
  usual: (day) => { store.write("day_overrides", day, undefined); closeSheet(); toast("Back to your usual day"); },
};
export const forms = {
  day: (f) => {
    if (f.day_job && toMin(f.dj_end) <= toMin(f.dj_start)) return "The day job has to end after it starts.";
    if (f.mode === "shift" && toMin(f.end) <= toMin(f.start)) return "The shift has to end after it starts, before midnight.";
    store.write("day_overrides", f.day, { day_job: Boolean(f.day_job), dj_start: f.dj_start, dj_end: f.dj_end,
      shift: f.mode === "shift" ? [f.start, f.end] : f.mode === "tbd" ? "tbd" : null });
    closeSheet();
    toast("Saved");
  },
  weekend: (f) => {
    const long = Math.round(Number(f.length) * 60);
    if ([5, 6].some((i) => f[`work${i}`] && toMin(f[`start${i}`]) + long >= 1440)) return "That shift would run past midnight. Check the start and length.";
    for (const i of [5, 6]) {
      const start = toMin(f[`start${i}`]);
      store.write("day_overrides", f[`day${i}`], { day_job: false, shift: f[`work${i}`] ? [toHhmm(start), toHhmm(start + long)] : null });
    }
    closeSheet();
    toast("Weekend saved");
  },
};
