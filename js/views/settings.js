import * as store from "../store.js";
import { DAY_NAMES } from "../dates.js";
import { fmt, toMin } from "../planner.js";
import { closeSheet, field, giveFile, html, openSheet, options, toast, toggle } from "../ui.js";
import { accountCard } from "./account.js";

export const title = () => "Settings";
const REMINDERS = { water: "Water", meals: "Meals and snacks", shift_prep: "Shift prep and leaving", class: "Class", bedtime: "Bedtime", wake_up: "Wake-up" };
const number = (name, value, min, max, step = 1) => html`<input type="number" inputmode="decimal" required name="${name}" value="${value}" min="${min}" max="${max}" step="${step}">`;
const text = (name, value) => html`<input type="text" required maxlength="80" name="${name}" value="${value}">`;
const time = (name, value) => html`<input type="time" required name="${name}" value="${value}">`;

export function render() {
  const s = store.get("settings"), n = store.get("names"), h = store.get("day_job_hours"), r = store.get("reminders");
  return html`${accountCard()}
  <section><div class="head"><h2>Your usual week</h2><span>tap to change</span></div>
    <ul class="rows">${store.get("usual_week").map((u, i) => html`<li><button class="line" data-act="usual-day" data-arg="${i}"><span class="what">${DAY_NAMES[i]}
      <small>${[u.day_job && n.day_job, Array.isArray(u.shift) && `${n.shift} ${u.shift.map((t) => fmt(toMin(t))).join(" to ")}`, u.shift === "tbd" && `${n.shift}, time varies`].filter(Boolean).join(", ") || "Off"}</small></span></button></li>`)}</ul></section>
  <form data-form="settings">
    <section><div class="head"><h2>Sleep, water and travel</h2></div>
      <div class="two">${field("Sleep goal (hours)", number("sleep_hours", s.sleep_hours, 5, 10, 0.25))}${field("Up before day job (min)", number("wake_before_day_job_min", s.wake_before_day_job_min, 15, 120))}</div>
      <div class="two">${field("Water goal (glasses)", number("water_goal", s.water_goal, 4, 16))}${field("Water reminder", html`<select name="water_every_min">${options([60, 90, 120, 150, 180].map((m) => [m, `every ${m} min`]), s.water_every_min)}</select>`)}</div>
      <div class="two">${field("Travel to shift (min)", number("travel_to_min", s.travel_to_min, 0, 180))}${field("Travel home (min)", number("travel_home_min", s.travel_home_min, 0, 180))}</div></section>
    <section><div class="head"><h2>Class and jobs</h2></div>
      ${field("Class name", text("class", n.class))}
      <div class="two">${field("Class starts", time("class_start", s.class_start))}${field("Length (min)", number("class_min", s.class_min, 15, 240))}</div>
      ${field("Day job name", text("day_job", n.day_job))}${field("Day job where", text("day_job_where", n.day_job_where))}
      <div class="two">${field("Usually starts", time("start", h.start))}${field("Usually ends", time("end", h.end))}</div>
      ${field("Shift job name", text("shift", n.shift))}
      ${field("Time zone", text("timezone", s.timezone), "For example America/Vancouver")}</section>
    <section><div class="head"><h2>Reminders shown on Today</h2></div>${Object.entries(REMINDERS).map(([k, label]) => toggle(`r_${k}`, label, r[k]))}</section>
    <p class="problem" role="alert"></p><button class="btn main">Save settings</button>
  </form>
  <section><div class="head"><h2>Backup</h2></div><p class="empty">A file with everything in the app. Keep it somewhere private.</p>
    <button class="btn" data-act="backup">Save a backup file</button></section>`;
}

export const actions = {
  "usual-day": (i) => {
    const u = store.get("usual_week")[i], n = store.get("names"), on = Array.isArray(u.shift);
    openSheet(`Usual ${DAY_NAMES[i]}`, html`<form data-form="usual-day"><input type="hidden" name="i" value="${i}">
      ${toggle("day_job", `Working ${n.day_job}`, u.day_job)}
      ${field(n.shift, html`<select name="mode">${options([["none", "No shift"], ["shift", "Same shift every week"], ["tbd", "Working, time varies"]], on ? "shift" : u.shift === "tbd" ? "tbd" : "none")}</select>`)}
      <div class="two">${field("Shift starts", time("start", on ? u.shift[0] : "16:30"))}${field("Shift ends", time("end", on ? u.shift[1] : "21:30"))}</div>
      <p class="problem" role="alert"></p><button class="btn main">Save</button></form>`);
  },
  backup: () => giveFile("assistant-backup.json", JSON.stringify(store.backup(), null, 2), "application/json"),
};
export const forms = {
  "usual-day": (f) => {
    if (f.mode === "shift" && toMin(f.end) <= toMin(f.start)) return "The shift has to end after it starts, before midnight.";
    const week = store.get("usual_week");
    week[Number(f.i)] = { ...week[Number(f.i)], day_job: Boolean(f.day_job), shift: f.mode === "shift" ? [f.start, f.end] : f.mode === "tbd" ? "tbd" : null };
    store.put("usual_week", week);
    closeSheet();
    toast("Saved");
  },
  settings: (f) => {
    try { new Intl.DateTimeFormat("en", { timeZone: f.timezone.trim() }); } catch { return "That time zone isn't one I know. Try America/Vancouver."; }
    if (toMin(f.end) <= toMin(f.start)) return "The day job has to end after it starts.";
    const s = store.get("settings");
    for (const k of ["sleep_hours", "wake_before_day_job_min", "water_goal", "water_every_min", "travel_to_min", "travel_home_min", "class_min"]) s[k] = Number(f[k]);
    store.put("settings", { ...s, class_start: f.class_start, timezone: f.timezone.trim() });
    store.put("names", { ...store.get("names"), class: f.class.trim(), day_job: f.day_job.trim(), day_job_where: f.day_job_where.trim(), shift: f.shift.trim() });
    store.put("day_job_hours", { start: f.start, end: f.end });
    store.put("reminders", Object.fromEntries(Object.keys(REMINDERS).map((k) => [k, Boolean(f[`r_${k}`])])));
    toast("Settings saved");
  },
};
