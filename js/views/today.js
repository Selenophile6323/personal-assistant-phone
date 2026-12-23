import * as store from "../store.js";
import { addDays, longDay, mondayOf, nowIn, planNow, shortDay, weekday } from "../dates.js";
import { blockKey, dur, fmt, nowAndNext, planWeek, reminders, timeline } from "../planner.js";
import { billDates, dollars, paydays } from "../money.js";
import { onDay, when } from "../appointments.js";
import { blockRow, closeSheet, field, hours, html, icon, moneyInput, note, openSheet, options, ribbon, toast } from "../ui.js";

const QUOTES = ["Small steps add up.", "Show up, even on slow days.", "Rest is part of the work.",
  "Progress, not perfection.", "You've handled hard days before.", "One task at a time.",
  "Today's effort builds tomorrow.", "Keep going. It's working.", "Done beats perfect.",
  "Learn one new thing today.", "Courage grows with each try.", "Be proud of how far you've come.",
  "Your pace is still progress.", "Start where you are.", "Consistency beats intensity.",
  "Every expert was a beginner.", "Hard work quietly pays off.", "Make today count.",
  "Breathe. Then begin.", "Growth feels like effort."];
const MANTRAS = ["I am calm, focused and capable.", "Good opportunities find me.", "I grow a little every day.",
  "My dream role is on its way.", "I deserve rest and success.", "Abundance flows into my life.",
  "I attract the right people.", "I trust my timing.", "I am ready for what I asked for.",
  "My skills open new doors.", "I am healthy, rested and strong.", "Everything I need comes to me.",
  "I am proud of the life I build.", "My hard work turns into wins."];

const settings = () => store.get("settings");
const now = () => planNow(settings().timezone);
export const calendarToday = () => nowIn(settings().timezone).day;
// Day number counted the way Python counts it, so phone and laptop show the same line each day.
const ordinal = (day) => Date.parse(`${day}T00:00:00Z`) / 86400000 + 719163;
const daily = (items, day, step = 1) => items[(ordinal(day) * step) % items.length];

export const title = () => longDay(now().day);

export function render() {
  const { day, minute } = now();
  const plan = planWeek(mondayOf(day), store.planConfig())[weekday(day)];
  const { now: cur, next } = nowAndNext(plan, minute);
  const tl = timeline(plan);
  const appts = store.list("appointments");
  const date = calendarToday();
  const at = (a) => `${a.time ? when(a) : "all day"}${a.place ? `, ${a.place}` : ""}`;

  const items = tl.filter((b) => !["free", "sleep"].includes(b.kind));
  const done = new Set(store.all("checklist").filter(([k]) => k.startsWith(day)).map(([k]) => k.slice(11)));
  const ticked = items.filter((b) => done.has(blockKey(b))).length;

  return html`
  <section class="hero">
    <p class="small">Now${cur && `, until ${fmt(cur.end)}`}</p>
    <h2>${cur ? cur.label : "Nothing planned"}</h2>
    ${ribbon(tl, minute)}${hours}
    <dl><div><dt>Next${next && ` at ${fmt(next.start)}`}</dt><dd>${next ? next.label : "Nothing else today"}</dd></div>
    <div><dt>Tonight</dt><dd>Bed by ${fmt(plan.bed)}<br>${dur(plan.sleep)} of sleep</dd></div></dl>
  </section>
  ${onDay(appts, date).map((a) => note("info", html`<b>Today: ${a.title}</b>, ${at(a)}`))}
  ${onDay(appts, addDays(date, 1)).map((a) => note("info", html`<b>Tomorrow: ${a.title}</b>, ${at(a)}${a.notes && `. ${a.notes}`}`))}
  ${plan.warnings.map((w) => note("warn", w))}
  <p class="quote">${daily(QUOTES, day)}<br>${daily(MANTRAS, day, 5)}</p>
  ${water(day)}
  <section>
    <div class="head"><h2>Checklist</h2><span>${ticked} of ${items.length} done</span></div>
    <ul class="rows">${items.map((b) => html`<li><label class="tick ${b.end <= minute ? "past" : ""}">
      ${blockRow(b, html`<input type="checkbox" data-change="tick" data-arg="${day}|${blockKey(b)}" ${done.has(blockKey(b)) ? "checked" : ""}>`)}</label></li>`)}</ul>
    ${plan.notes.length > 0 && html`<details><summary>Tips for today</summary>${plan.notes.map((n) => html`<p>${n}</p>`)}</details>`}
    ${nudges(plan, minute)}
  </section>
  ${money(date)}
  <section>
    <div class="head"><h2>Three good things</h2></div>
    ${[0, 1, 2].map((i) => html`<input class="good" type="text" aria-label="Good thing ${i + 1}" placeholder="Good thing ${i + 1}"
      maxlength="300" data-change="good" data-arg="${day}|${i}" value="${store.read("gratitude", `${day}|${i}`) || ""}">`)}
  </section>`;
}

function water(day) {
  const goal = Math.trunc(settings().water_goal);
  const glasses = store.read("water", day) || 0;
  const days = Array.from({ length: 14 }, (_, i) => addDays(day, i - 13));
  const counts = days.map((d) => store.read("water", d) || 0);
  const top = Math.max(goal, ...counts);
  return html`<section>
    <div class="head"><h2>Water</h2><span>${glasses} of ${goal} glasses</span></div>
    <div class="water">
      <button class="round big" data-act="water" data-arg="-1" aria-label="Remove a glass" ${glasses ? "" : "disabled"}>−</button>
      <div class="glasses" role="img" aria-label="${glasses} of ${goal} glasses">${Array.from({ length: Math.max(goal, glasses) }, (_, i) => html`<i class="${i < glasses ? "full" : ""}"></i>`)}</div>
      <button class="round big main" data-act="water" data-arg="1" aria-label="Add a glass">+</button>
    </div>
    <details><summary>Last 14 days</summary>
      <div class="columns" style="--goal:${goal / top}">${days.map((d, i) => html`<div title="${shortDay(d)}: ${counts[i]} glasses">
        <b>${counts[i]}</b><i style="height:${counts[i] / top * 98}px"></i></div>`)}</div>
      <p class="ends"><span>${shortDay(days[0])}</span><span>dashed line: goal of ${goal}</span><span>Today</span></p>
    </details></section>`;
}

function nudges(plan, minute) {
  const left = reminders(plan, store.get("reminders"), Math.max(15, Math.trunc(settings().water_every_min))).filter(([t]) => t >= minute);
  return html`<details><summary>Reminders left today (${left.length})</summary>
    ${left.length ? html`<ul class="plain">${left.map(([t, text]) => html`<li><span class="when">${fmt(t)}</span> ${text}</li>`)}</ul>` : html`<p>No more reminders today.</p>`}</details>`;
}

function money(date) {
  const pays = paydays(store.get("income"), date, 6).filter((p) => p.date <= addDays(date, 7));
  const bills = billDates(store.get("bills"), date, 7);
  const missing = store.get("bills").filter((b) => !b.due_day).map((b) => b.bill);
  const rows = [...pays.map((p) => ({ date: p.date, what: `Payday from ${p.from}`, amount: "" })),
    ...bills.map((b) => ({ date: b.date, what: b.bill, amount: dollars(b.amount) }))].sort((a, b) => (a.date < b.date ? -1 : 1));
  return html`<section>
    <div class="head"><h2>Money, next 7 days</h2></div>
    ${rows.length ? html`<ul class="rows">${rows.map((r) => html`<li class="line"><span class="when wide">${shortDay(r.date)}</span><span class="what">${r.what}</span><b>${r.amount}</b></li>`)}</ul>`
      : html`<p class="empty">No paydays or bills this week.</p>`}
    ${missing.length > 0 && html`<p class="empty">Add due days on the Budget page to see these here: ${missing.join(", ")}.</p>`}
    <button class="btn" data-act="expense">${icon("plus")}Log an expense</button></section>`;
}

/** The expense form, also used from the Budget page. */
export function expenseSheet(e = {}) {
  const cats = [...new Set([...store.get("budget").map((b) => b.item), "Other", ...(e.category ? [e.category] : [])])];
  openSheet(e.id ? "Edit expense" : "Log an expense", html`<form data-form="expense"><input type="hidden" name="id" value="${e.id || ""}">
    ${field("Amount ($)", moneyInput("amount", e.amount, "required"))}
    ${field("Category", html`<select name="category">${options(cats, e.category)}</select>`)}
    ${field("What was it?", html`<input name="description" type="text" maxlength="200" value="${e.description || ""}">`)}
    ${field("Paid with", html`<select name="method">${options(["Debit", "Credit", "Cash"], e.method)}</select>`)}
    ${field("Date", html`<input name="day" type="date" required value="${e.day || calendarToday()}">`)}
    <p class="problem" role="alert"></p>
    <button class="btn main">Save expense</button>
    ${e.id && html`<button type="button" class="btn quiet" data-act="delete-item" data-arg="expenses/${e.id}">Delete</button>`}</form>`);
}

export const actions = {
  water: (step) => { const { day } = now(); store.write("water", day, Math.max(0, (store.read("water", day) || 0) + Number(step))); },
  expense: () => expenseSheet(),
  "delete-item": (arg) => {
    const [collection, id] = arg.split("/");
    const old = store.read(collection, id);
    store.write(collection, id, undefined);
    closeSheet();
    toast("Deleted", () => store.write(collection, id, old));
  },
};
export const changes = {
  tick: (key, el) => store.write("checklist", key, el.checked ? true : undefined),
  good: (key, el) => store.write("gratitude", key, el.value.trim() || undefined),
};
export const forms = {
  expense: ({ id, amount, ...rest }) => {
    if (!(Number(amount) > 0)) return "Enter an amount above zero.";
    store.saveItem("expenses", { ...(id && { id }), ...rest, amount: Number(amount) });
    closeSheet();
    toast(`Saved ${dollars(Number(amount))} for ${rest.category}`);
  },
};
