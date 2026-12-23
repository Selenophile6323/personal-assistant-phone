import * as store from "../store.js";
import { addDays, addMonths, monthYear, shortDay } from "../dates.js";
import { billDates, dollars, grossPerMonth, paydays, sum } from "../money.js";
import { closeSheet, field, html, icon, moneyInput, note, openSheet, options, pick, tile, toast, toggle } from "../ui.js";
import { calendarToday, expenseSheet } from "./today.js";

let back = 0;                 // months before this one
let tab = "spending";
export const title = () => "Budget";
const month = () => addMonths(`${calendarToday().slice(0, 7)}-01`, -back);
const inMonth = (list) => list.filter((x) => x.day.startsWith(month().slice(0, 7)));
const total = (list, key = "amount") => sum(list.map((x) => Number(x[key]) || 0));

export function render() {
  const first = `${calendarToday().slice(0, 7)}-01`;
  const budget = store.get("budget"), spent = total(inMonth(store.list("expenses")));
  const takeHome = Number(store.get("take_home")), planned = total(budget, "budget");
  return html`
  <select class="month" data-change="month" aria-label="Month">${options(Array.from({ length: 12 }, (_, i) => [i, monthYear(addMonths(first, -i))]), back)}</select>
  <div class="tiles">
    ${tile("Spent", dollars(spent), monthYear(month()))}
    ${tile("Budgeted", dollars(planned), `${budget.length} items`)}
    ${tile("Take-home pay", dollars(takeHome), store.get("take_home_is_estimate") ? "estimate" : "confirmed")}
    ${tile("Left for cards", dollars(takeHome - planned), "take-home minus budget")}
  </div>
  ${pick("tab", [["spending", "Spending"], ["plan", "Plan"], ["bills", "Bills"], ["income", "Income"]], tab, "Budget section")}
  ${{ spending, plan, bills, income }[tab]()}`;
}

function spending() {
  const list = inMonth(store.list("expenses")).reverse();
  const by = {};
  for (const e of list) by[e.category] = (by[e.category] || 0) + Number(e.amount);
  const rows = store.get("budget").filter((b) => b.item !== "Savings").map((b) => ({ name: b.item, budget: Number(b.budget), spent: by[b.item] || 0 }));
  // Anything logged under a name that's no longer in the plan still counts.
  for (const name of Object.keys(by)) if (!rows.some((r) => r.name === name)) rows.push({ name, budget: 0, spent: by[name] });
  return html`<section>
    <button class="btn main" data-act="expense">${icon("plus")}Log an expense</button>
    <ul class="meters">${rows.map((r) => {
      const over = r.spent > r.budget;
      return html`<li><span>${r.name}</span><span><b>${dollars(r.spent)}</b> of ${dollars(r.budget)}</span>
        <div class="meter ${over ? "over" : ""}"><i style="width:${Math.min(100, r.budget ? r.spent / r.budget * 100 : r.spent ? 100 : 0)}%"></i></div>
        ${over && html`<small>${dollars(r.spent - r.budget)} over budget</small>`}</li>`;
    })}</ul></section>
  <section><div class="head"><h2>Expenses</h2>${list.length > 0 && html`<span>tap to edit</span>`}</div>
    ${list.length ? html`<ul class="rows">${list.map((e) => html`<li><button class="line" data-act="edit-expense" data-arg="${e.id}">
      <span class="when wide">${shortDay(e.day)}</span><span class="what">${e.description || e.category}<small>${e.category}, ${e.method}</small></span><b>${dollars(Number(e.amount))}</b></button></li>`)}</ul>`
      : html`<p class="empty">No expenses logged for this month yet.</p>`}</section>`;
}

function plan() {
  return html`<section><ul class="rows">${store.get("budget").map((b, i) => html`<li><button class="line" data-act="budget-row" data-arg="${i}">
    <span class="what">${b.item}${b.note && html`<small>${b.note}</small>`}</span><b>${dollars(Number(b.budget))}</b></button></li>`)}</ul>
    <button class="btn" data-act="budget-row">${icon("plus")}Add a budget line</button></section>`;
}

function bills() {
  const list = store.get("bills"), next = billDates(list, calendarToday(), 31);
  return html`<section><ul class="rows">${list.map((b, i) => html`<li><button class="line" data-act="bill-row" data-arg="${i}">
    <span class="what">${b.bill}<small>${b.due_day ? `due on day ${b.due_day} of the month` : "no due day yet"}</small></span><b>${dollars(Number(b.amount))}</b></button></li>`)}</ul>
    <button class="btn" data-act="bill-row">${icon("plus")}Add a bill</button></section>
  ${next.length > 0 && html`<section><div class="head"><h2>Due in the next 31 days</h2></div><ul class="rows">${next.map((b) => html`<li class="line">
    <span class="when wide">${shortDay(b.date)}</span><span class="what">${b.bill}</span><b>${dollars(Number(b.amount))}</b></li>`)}</ul></section>`}`;
}

function income() {
  const per = store.get("per_paycheck"), skip = new Set(store.get("no_transfer_days") || []), notes = store.get("payday_notes") || {};
  const today = calendarToday(), jobs = store.get("income"), deposits = store.list("deposits").reverse();
  return html`
  ${store.get("take_home_is_estimate") && note("info", "Take-home pay is still an estimate. Log your real paycheques, then update it under Pay settings.")}
  <section><div class="head"><h2>Next paydays</h2></div>
    <ul class="rows">${paydays(jobs, addDays(today, -14), 8).map((p) => html`<li class="line ${p.date < today ? "past" : ""}"><span class="when wide">${shortDay(p.date)}</span>
      <span class="what">${p.from}<small>${skip.has(p.date) ? "no transfers planned" : `${dollars(per.savings)} to savings, ${dollars(per.cards)} to cards`}${notes[p.date] && `. ${notes[p.date]}`}</small></span></li>`)}</ul></section>
  <section><div class="head"><h2>Paycheques logged</h2></div>
    ${deposits.length ? html`<ul class="rows">${deposits.map((d) => html`<li><button class="line" data-act="deposit" data-arg="${d.id}"><span class="when wide">${shortDay(d.day)}</span>
      <span class="what">${d.source}</span><b>${dollars(Number(d.amount))}</b></button></li>`)}</ul>` : html`<p class="empty">None yet. Log what actually landed in your account.</p>`}
    <button class="btn main" data-act="deposit">${icon("plus")}Log a paycheque</button>
    <button class="btn" data-act="pay-settings">Pay settings</button>
    <p class="empty">Before tax, your hourly rates come to about ${dollars(sum(jobs.map((j) => grossPerMonth(j.hourly, j.hours_per_week))))} a month.</p></section>`;
}

// ---- editing one row of a saved list (budget lines, bills) ------------------------------------
export function saveRow(key, index, row) {
  const list = store.get(key);
  if (index === "") list.push(row); else list[Number(index)] = { ...list[Number(index)], ...row };
  store.put(key, list);
  closeSheet();
  toast("Saved");
}
export function deleteRow(arg) {
  const [key, index] = arg.split("/");
  const before = store.get(key);
  store.put(key, before.filter((_, i) => i !== Number(index)));
  closeSheet();
  toast("Deleted", () => store.put(key, before));
}
export const rowSheet = (name, key, index, body, form) => openSheet(index === undefined ? `Add ${name}` : `Edit ${name}`, html`<form data-form="${form}">
  <input type="hidden" name="index" value="${index ?? ""}">${body}<p class="problem" role="alert"></p><button class="btn main">Save</button>
  ${index !== undefined && html`<button type="button" class="btn quiet" data-act="delete-row" data-arg="${key}/${index}">Delete</button>`}</form>`);

function paySettings() {
  const per = store.get("per_paycheck");
  openSheet("Pay settings", html`<form data-form="pay-settings">
    ${field("Take-home pay per month ($)", moneyInput("take_home", store.get("take_home"), "required"))}
    ${toggle("estimate", "This is still an estimate", store.get("take_home_is_estimate"))}
    <div class="two">${field("To savings each payday ($)", moneyInput("savings", per.savings, "required"))}${field("To cards each payday ($)", moneyInput("cards", per.cards, "required"))}</div>
    ${store.get("income").map((j, i) => html`<fieldset><legend>${j.source}</legend>
      <div class="two">${field("Hourly ($)", moneyInput(`hourly${i}`, j.hourly, "required"))}${field("Hours a week", html`<input type="number" inputmode="decimal" step="0.25" min="0" required name="hours${i}" value="${j.hours_per_week}">`)}</div>
      <div class="two">${field("A past payday", html`<input type="date" required name="first${i}" value="${j.first_payday}">`)}${field("Paid every (days)", html`<input type="number" inputmode="numeric" min="1" max="31" required name="every${i}" value="${j.every_days ?? 14}">`)}</div></fieldset>`)}
    <p class="problem" role="alert"></p><button class="btn main">Save pay settings</button></form>`);
}

export const actions = {
  tab: (t) => { tab = t; },
  "edit-expense": (id) => expenseSheet({ id, ...store.read("expenses", id) }),
  "budget-row": (i) => {
    const b = i === undefined ? {} : store.get("budget")[i];
    rowSheet("budget line", "budget", i, html`${field("Name", html`<input name="item" type="text" required maxlength="80" value="${b.item || ""}">`)}
      ${field("Monthly budget ($)", moneyInput("budget", b.budget, "required"))}${field("Note (optional)", html`<input name="note" type="text" maxlength="200" value="${b.note || ""}">`)}`, "budget-row");
  },
  "bill-row": (i) => {
    const b = i === undefined ? {} : store.get("bills")[i];
    rowSheet("bill", "bills", i, html`${field("Name", html`<input name="bill" type="text" required maxlength="80" value="${b.bill || ""}">`)}
      ${field("Amount ($)", moneyInput("amount", b.amount, "required"))}${field("Due day of the month", html`<input name="due" type="number" inputmode="numeric" min="1" max="31" value="${b.due_day ?? ""}">`, "Leave blank if you don't know it yet.")}`, "bill-row");
  },
  "delete-row": deleteRow,
  deposit: (id) => {
    const d = id ? store.read("deposits", id) : {};
    openSheet(id ? "Edit paycheque" : "Log a paycheque", html`<form data-form="deposit"><input type="hidden" name="id" value="${id || ""}">
      ${field("Amount ($)", moneyInput("amount", d.amount, "required"))}
      ${field("From", html`<select name="source">${options([...new Set([...store.get("income").map((j) => j.source), "Other", ...(d.source ? [d.source] : [])])], d.source)}</select>`)}
      ${field("Date", html`<input type="date" name="day" required value="${d.day || calendarToday()}">`)}
      <p class="problem" role="alert"></p><button class="btn main">Save paycheque</button>
      ${id && html`<button type="button" class="btn quiet" data-act="delete-item" data-arg="deposits/${id}">Delete</button>`}</form>`);
  },
  "pay-settings": paySettings,
};
export const changes = { month: (_, el) => { back = Number(el.value); } };
export const forms = {
  "budget-row": (f) => saveRow("budget", f.index, { item: f.item.trim(), budget: Number(f.budget), note: f.note.trim() }),
  "bill-row": (f) => saveRow("bills", f.index, { bill: f.bill.trim(), amount: Number(f.amount), due_day: f.due ? Number(f.due) : null }),
  deposit: ({ id, amount, source, day }) => {
    if (!(Number(amount) > 0)) return "Enter an amount above zero.";
    store.saveItem("deposits", { ...(id && { id }), day, source, amount: Number(amount) });
    closeSheet();
    toast(`Saved ${dollars(Number(amount))}`);
  },
  "pay-settings": (f) => {
    store.put("take_home", Number(f.take_home));
    store.put("take_home_is_estimate", Boolean(f.estimate));
    store.put("per_paycheck", { savings: Number(f.savings), cards: Number(f.cards) });
    store.put("income", store.get("income").map((j, i) => ({ ...j, hourly: Number(f[`hourly${i}`]), hours_per_week: Number(f[`hours${i}`]),
      first_payday: f[`first${i}`], every_days: Number(f[`every${i}`]) })));
    closeSheet();
    toast("Saved");
  },
};
