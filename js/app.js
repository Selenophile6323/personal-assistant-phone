// The starting point: draws the header, the tabs and the current page, and sends taps to the right page.

import * as store from "./store.js";
import * as cloud from "./cloud.js";
import { closeSheet, html, icon, runUndo } from "./ui.js";
import * as today from "./views/today.js";
import * as schedule from "./views/schedule.js";
import * as appointments from "./views/appointments.js";
import * as budget from "./views/budget.js";
import * as debt from "./views/debt.js";
import * as settings from "./views/settings.js";
import * as account from "./views/account.js";

const PAGES = { today, schedule, appointments, budget, debt, settings };
const TABS = [["today", "Today"], ["schedule", "Schedule"], ["appointments", "Appts"], ["budget", "Budget"], ["debt", "Debt"]];
const $ = (id) => document.getElementById(id);
const views = [...Object.values(PAGES), account];
const actions = Object.assign({ close: closeSheet, undo: runUndo, retry: () => store.sync() }, ...views.map((v) => v.actions || {}));
const forms = Object.assign({}, ...views.map((v) => v.forms || {}));
const changes = Object.assign({}, ...views.map((v) => v.changes || {}));

const current = () => { const p = location.hash.slice(1); return p in PAGES ? p : "today"; };

function statusChip() {
  if (store.isSample()) return html`<button class="chip" data-act="account">Sample data</button>`;
  const text = { idle: "Synced", saving: "Saving", offline: "Offline", signin: "Sign in again", waiting: "Setting up", error: "Not synced" }[store.syncStatus()];
  return html`<button class="chip" data-act="account">${text}</button>`;
}

function drawTop() {
  const page = current();
  $("top").innerHTML = html`<h1>${store.ready() ? PAGES[page].title() : "Personal assistant"}</h1>${statusChip()}
    <a class="round" href="${page === "settings" ? "#today" : "#settings"}" aria-label="${page === "settings" ? "Close settings" : "Settings"}">${icon(page === "settings" ? "close" : "settings")}</a>`;
}

function draw() {
  const page = current();
  drawTop();
  // Sections that were opened stay open when the same page is redrawn.
  const same = $("page").className === page;
  const open = same ? [...$("page").querySelectorAll("details")].map((d) => d.open) : [];
  $("page").innerHTML = store.ready() ? PAGES[page].render() : account.waiting();
  $("page").className = page;
  $("page").querySelectorAll("details").forEach((d, i) => { d.open = Boolean(open[i]); });
  $("tabs").innerHTML = html`${TABS.map(([id, label]) => html`<a href="#${id}" ${id === page ? 'aria-current=page' : ""}>${icon(id)}<span>${label}</span></a>`)}`;
  if (store.ready()) PAGES[page].after?.();
}

// Don't redraw under someone's fingers while they are typing.
let stale = false;
const typing = () => $("page").contains(document.activeElement) && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)
  && document.activeElement.type !== "checkbox";
function drawSoon() { if (typing()) { stale = true; drawTop(); } else { stale = false; draw(); } }
document.addEventListener("focusout", () => setTimeout(() => { if (stale) drawSoon(); }));

document.addEventListener("click", (e) => {
  if (e.target === $("sheet")) { closeSheet(); return; }       // tapped outside the sheet
  const el = e.target.closest("[data-act]");
  if (!el || el.type === "checkbox") return;
  actions[el.dataset.act]?.(el.dataset.arg, el);
  if (!["close", "account"].includes(el.dataset.act) && !$("sheet").open) drawSoon();
});

document.addEventListener("change", (e) => {
  const act = e.target.dataset.change;
  if (!act) return;
  changes[act]?.(e.target.dataset.arg, e.target);
  if (!$("sheet").open && e.target.type !== "text") draw();
});

document.addEventListener("submit", (e) => {
  e.preventDefault();
  const form = e.target;
  const problem = form.querySelector(".problem");
  const show = (text) => { if (problem) { problem.textContent = text; problem.scrollIntoView({ block: "nearest" }); } };
  show("");
  // A form's handler returns a message if something needs fixing.
  Promise.resolve(forms[form.dataset.form](Object.fromEntries(new FormData(form)), form)).then((text) => {
    if (text) show(text);
    else { document.activeElement?.blur?.(); draw(); }
  });
});

window.addEventListener("hashchange", () => { closeSheet(); draw(); scrollTo(0, 0); });
store.onChange((what) => (what === "status" ? drawTop() : drawSoon()));

const wake = () => { if (document.visibilityState === "visible") { drawSoon(); store.sync(); } };
document.addEventListener("visibilitychange", wake);
window.addEventListener("online", wake);
setInterval(wake, 60000);          // keeps "Now" right, and picks up changes made on the laptop

draw();
if (cloud.user()) store.sync();
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("sw.js").catch(() => {});
