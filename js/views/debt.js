import * as store from "../store.js";
import { addMonths, monthYear, shortDay, shortMonth } from "../dates.js";
import { dollars, payoff, sum } from "../money.js";
import { field, html, icon, moneyInput, note, pick, tile, toast } from "../ui.js";
import { rowSheet, saveRow } from "./budget.js";
import { calendarToday } from "./today.js";

let trial = null;                // a payment being tried out, before it's made the plan
let strategy = "avalanche";
let chart = null;                // what the balance chart needs to draw itself
export const title = () => "Debt payoff";
const thisMonth = () => `${calendarToday().slice(0, 7)}-01`;

export function render() {
  const cards = store.get("cards"), planned = Number(store.get("monthly_card_payment"));
  const pay = trial ?? planned;
  const owed = sum(cards.map((c) => Number(c.balance)));
  chart = null;
  return html`
  <section><ul class="rows">${cards.map((c, i) => html`<li><button class="line" data-act="card-row" data-arg="${i}"><i class="dot s${i % 4}"></i>
      <span class="what">${c.name}<small>${c.apr}% interest, ${c.min_payment ? `${dollars(Number(c.min_payment))} minimum` : "minimum is a guess"}</small></span><b>${dollars(Number(c.balance))}</b></button></li>`)}</ul>
    <button class="btn" data-act="card-row">${icon("plus")}Add a card</button></section>
  ${owed > 0 ? results(cards, pay, planned, owed) : html`<p class="empty">${cards.length ? "Nothing owed. You did it." : "Add a card to see your payoff plan."}</p>`}
  ${progress()}`;
}

function results(cards, pay, planned, owed) {
  const r = payoff(cards, pay, strategy), start = thisMonth();
  const controls = html`<section>
    <div class="head"><h2>Monthly payment</h2></div>
    <div class="payment"><button class="round big" data-act="pay-step" data-arg="-25" aria-label="25 dollars less">−</button>
      <input id="pay" type="number" inputmode="decimal" min="1" step="0.01" data-change="pay" value="${pay}" aria-label="Monthly payment in dollars">
      <button class="round big" data-act="pay-step" data-arg="25" aria-label="25 dollars more">+</button></div>
    ${pay !== planned && html`<button class="btn main" data-act="pay-save">Make ${dollars(pay)} my plan</button>
      <button class="btn quiet" data-act="pay-reset">Back to ${dollars(planned)}</button>`}
    ${pick("strategy", [["avalanche", "Highest interest first"], ["snowball", "Smallest balance first"]], strategy, "Pay extra to")}</section>`;
  if (!r.finished) return html`${controls}${note("warn", `${dollars(pay)} a month doesn't cover the interest and minimums. Try a bigger payment.`)}`;

  chart = { cards: cards.filter((c) => Number(c.balance) > 0).map((c) => c.name), all: cards.map((c) => c.name), rows: r.rows, months: r.months, start, cardsNow: cards };
  const sheet = store.get("spreadsheet_plan");
  const others = [...new Set([-100, 0, 100, 200, 400].map((d) => Math.max(50, pay + d)))].map((amt) => [amt, payoff(cards, amt, strategy)]);
  return html`${controls}
  <section class="hero"><p class="small">Debt-free by</p><h2 class="huge">${monthYear(addMonths(start, r.months))}</h2><p>${r.months} months, ${dollars(owed)} owed now</p></section>
  <div class="tiles">${tile("Interest you'll pay", dollars(r.totalInterest), `${dollars(r.totalPaid)} paid in total`)}
    ${sheet ? tile("Spreadsheet plan", `${sheet.months} months`, `${dollars(sheet.interest)} interest`) : tile("Cards", cards.length, "in your plan")}</div>
  <section><div class="head"><h2>Balance by card</h2></div>
    <p class="key">${chart.cards.map((n) => html`<span><i class="s${chart.all.indexOf(n) % 4}"></i>${n}</span>`)}</p>
    <div id="chart"><svg role="img" aria-label="Each card's balance falling to zero by ${monthYear(addMonths(start, r.months))}. The numbers are in the month by month list below."></svg><p id="reading" class="empty">Slide a finger across to read a month.</p></div>
    <details><summary>Month by month</summary><div class="scroll"><table><thead><tr><th>Month</th><th>Card</th><th>Interest</th><th>Payment</th><th>Left</th></tr></thead>
      <tbody>${r.rows.map((x) => html`<tr><td>${shortMonth(addMonths(start, x.month))}</td><td>${x.card}</td><td>${dollars(x.interest)}</td><td>${dollars(x.payment)}</td><td>${dollars(x.end)}</td></tr>`)}</tbody></table></div></details></section>
  <section><div class="head"><h2>What if I pay more or less?</h2></div>
    <ul class="rows">${others.map(([amt, x]) => {
      const diff = r.totalInterest - x.totalInterest;
      return html`<li class="line"><b class="amount">${dollars(amt)}</b><span class="what">${x.finished ? html`${shortMonth(addMonths(start, x.months))}, ${x.months} months
        <small>${amt === pay ? "your choice" : diff >= 0 ? `saves ${dollars(diff)} of interest` : `costs ${dollars(-diff)} more interest`}</small>` : "Too little to clear the debt"}</span></li>`;
    })}</ul></section>`;
}

function progress() {
  const hist = store.all("balance_history").sort((a, b) => (a[0] < b[0] ? -1 : 1));
  if (hist.length < 2) return html`<section><div class="head"><h2>Your progress</h2></div><p class="empty">Each time you update a balance, the total is saved here so you can watch it fall.</p></section>`;
  const change = hist.at(-1)[1] - hist[0][1];
  return html`<section><div class="head"><h2>Your progress</h2><span>${change <= 0 ? `${dollars(-change)} paid off` : `${dollars(change)} more owed`}</span></div>
    <ul class="rows">${hist.slice(-8).reverse().map(([day, t]) => html`<li class="line"><span class="when wide">${shortDay(day)}</span><span class="what"></span><b>${dollars(t)}</b></li>`)}</ul></section>`;
}

/** Draws the balance lines once the page is on screen, so it knows how wide it is. */
export function after() {
  const svg = document.querySelector("#chart svg");
  if (!chart || !svg) return;
  const W = svg.clientWidth, H = 200, left = 54, right = 12, top = 10, bottom = 24, c = chart;
  const series = c.cards.map((name) => {
    const v = Array(c.months + 1).fill(0);
    v[0] = Number(c.cardsNow.find((x) => x.name === name).balance);
    for (const r of c.rows) if (r.card === name) v[r.month] = r.end;
    return { name, v };
  });
  const most = Math.max(...series.flatMap((s) => s.v));
  const unit = 10 ** Math.floor(Math.log10(most)), step = [0.5, 1, 2, 5].map((k) => k * unit).find((s) => most / s <= 4) || unit * 5;
  const max = Math.ceil(most / step) * step;
  const x = (m) => left + m / c.months * (W - left - right), y = (v) => top + (1 - v / max) * (H - top - bottom);
  const ticks = Array.from({ length: Math.round(max / step) + 1 }, (_, i) => i * step);
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.innerHTML = html`${ticks.map((t) => html`<line class="grid" x1="${left}" x2="${W - right}" y1="${y(t)}" y2="${y(t)}"/><text x="${left - 6}" y="${y(t) + 4}" text-anchor="end">$${t.toLocaleString("en-CA")}</text>`)}
    <text x="${left}" y="${H - 4}">Now</text><text x="${W - right}" y="${H - 4}" text-anchor="end">${shortMonth(addMonths(c.start, c.months))}</text>
    ${series.map((s) => html`<path class="s${c.all.indexOf(s.name) % 4}" d="M${s.v.map((v, m) => `${x(m)} ${y(v)}`).join("L")}"/>`)}
    <line id="scrub" y1="${top}" y2="${H - bottom}" x1="-9" x2="-9"/>`;
  const readAt = (e) => {
    const box = svg.getBoundingClientRect();
    const m = Math.min(c.months, Math.max(0, Math.round((e.clientX - box.left - left) / (W - left - right) * c.months)));
    svg.querySelector("#scrub").setAttribute("x1", x(m));
    svg.querySelector("#scrub").setAttribute("x2", x(m));
    document.getElementById("reading").textContent = `${m ? shortMonth(addMonths(c.start, m)) : "Now"}: ${series.map((s) => `${s.name} ${dollars(s.v[m])}`).join(", ")}`;
  };
  svg.onpointerdown = readAt;
  svg.onpointermove = readAt;
}
window.addEventListener("resize", () => after());

function saveBalanceTotal() {
  store.write("balance_history", calendarToday(), sum(store.get("cards").map((c) => Number(c.balance))));
}

export const actions = {
  "card-row": (i) => {
    const c = i === undefined ? {} : store.get("cards")[i];
    rowSheet("card", "cards", i, html`${field("Name", html`<input name="name" type="text" required maxlength="60" value="${c.name || ""}">`)}
      ${field("Balance ($)", moneyInput("balance", c.balance, "required"))}${field("Interest rate (%)", moneyInput("apr", c.apr, 'required max=100'))}
      ${field("Minimum payment ($)", moneyInput("min", c.min_payment), "Leave blank to use a guess: 3% of the balance, at least $10.")}`, "card-row");
  },
  strategy: (s) => { strategy = s; },
  "pay-step": (n) => { trial = Math.max(25, (trial ?? Number(store.get("monthly_card_payment"))) + Number(n)); },
  "pay-save": () => { store.put("monthly_card_payment", trial); trial = null; toast("That's your plan now"); },
  "pay-reset": () => { trial = null; },
};
export const changes = { pay: (_, el) => { trial = Number(el.value) > 0 ? Number(el.value) : null; } };
export const forms = {
  "card-row": (f) => {
    const name = f.name.trim();
    if (store.get("cards").some((c, i) => c.name === name && String(i) !== f.index)) return "You already have a card with that name.";
    saveRow("cards", f.index, { name, balance: Number(f.balance), apr: Number(f.apr), min_payment: f.min ? Number(f.min) : null });
    saveBalanceTotal();
  },
};
