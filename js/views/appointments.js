import * as store from "../store.js";
import { addDays, shortDay } from "../dates.js";
import { daysAway, toIcs, upcoming, when } from "../appointments.js";
import { closeSheet, field, giveFile, html, icon, openSheet, toast, toggle } from "../ui.js";
import { calendarToday } from "./today.js";

export const title = () => "Appointments";

export function render() {
  const today = calendarToday(), all = store.list("appointments");
  const next = upcoming(all, today), past = all.filter((a) => a.day < today).reverse();
  return html`
  <button class="btn main" data-act="appt">${icon("plus")}Add an appointment</button>
  <section>${next.length ? html`<ul class="cards">${next.map((a) => html`<li>
      <button class="body" data-act="appt" data-arg="${a.id}"><small>${daysAway(a, today)}</small><b>${a.title}</b>
        <span>${shortDay(a.day)}, ${when(a)}${a.place && html`<br>${a.place}`}</span>${a.notes && html`<span>${a.notes}</span>`}</button>
      <button class="btn small" data-act="ics" data-arg="${a.id}">${icon("calendar")}Add to calendar</button></li>`)}</ul>`
    : html`<p class="empty">Nothing coming up. Add your first appointment above.</p>`}
  <p class="empty">Today shows a reminder the day before. "Add to calendar" also sets a phone alert the day before.</p>
  ${past.length > 0 && html`<details><summary>Past appointments (${past.length})</summary><ul class="plain">${past.map((a) =>
    html`<li><span class="when wide">${shortDay(a.day)}</span> ${a.title}</li>`)}</ul></details>`}</section>`;
}

function sheet(id) {
  const a = id ? { id, ...store.read("appointments", id) } : {};
  openSheet(id ? "Edit appointment" : "Add an appointment", html`<form data-form="appt"><input type="hidden" name="id" value="${id || ""}">
    ${field("What is it?", html`<input name="title" type="text" required maxlength="120" placeholder="Dentist, interview, doctor" value="${a.title || ""}">`)}
    ${field("Date", html`<input name="day" type="date" required value="${a.day || addDays(calendarToday(), 1)}">`)}
    ${field("Time", html`<input name="time" type="time" value="${a.time || (id ? "" : "10:00")}">`)}
    ${toggle("allday", "All day", Boolean(id) && !a.time)}
    ${field("Where (optional)", html`<input name="place" type="text" maxlength="200" value="${a.place || ""}">`)}
    ${field("Notes (optional)", html`<textarea name="notes" rows="3" maxlength="1000" placeholder="Bring ID, address, phone number">${a.notes || ""}</textarea>`)}
    <p class="problem" role="alert"></p><button class="btn main">Save appointment</button>
    ${id && html`<button type="button" class="btn quiet" data-act="delete-item" data-arg="appointments/${id}">Delete</button>`}</form>`);
}

export const actions = {
  appt: sheet,
  ics: (id) => {
    const a = { id, ...store.read("appointments", id) };
    giveFile(`${a.title.slice(0, 30).replace(/[^\p{L}\p{N} -]/gu, "") || "appointment"}.ics`, toIcs(a), "text/calendar");
  },
};
export const forms = {
  appt: ({ id, title: name, day, time, allday, place, notes }) => {
    if (!name.trim()) return "Give the appointment a name first.";
    if (!allday && !time) return "Pick a time, or turn on All day.";
    store.saveItem("appointments", { ...(id && { id }), day, time: allday ? null : time, title: name.trim(), place: place.trim(), notes: notes.trim() });
    closeSheet();
    toast(`Saved ${name.trim()}`);
  },
};
