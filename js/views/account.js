// Signing in and out, and the screens around it.

import * as cloud from "../cloud.js";
import * as store from "../store.js";
import { closeSheet, field, html, openSheet, toast } from "../ui.js";

const STATUS = {
  idle: "Everything is saved online and shared with your laptop.",
  saving: "Saving your latest changes.",
  offline: "No connection right now. Changes are kept on this phone and sent when you're back online.",
  signin: "Your sign-in ran out. Sign in again to keep sharing. Nothing on this phone is lost.",
  waiting: "This account has no data yet.",
  error: "Couldn't sync just now. Your changes are safe on this phone and I'll keep trying.",
};

const signInForm = () => html`<form data-form="sign-in">
  ${field("Email", html`<input name="email" type="email" autocomplete="username" autocapitalize="off" required value="${cloud.user()?.email || ""}">`)}
  ${field("Password", html`<input name="password" type="password" autocomplete="current-password" required>`)}
  <p class="problem" role="alert"></p><button class="btn main">Sign in</button></form>`;

export function accountCard() {
  if (store.isSample()) {
    return html`<section class="account"><div class="head"><h2>You're looking at sample data</h2></div>
      <p>The names and numbers are made up. Changes you make here stay on this phone.</p>
      ${cloud.configured() && html`<button class="btn main" data-act="account">Sign in to your own data</button>`}</section>`;
  }
  return html`<section class="account"><div class="head"><h2>Phone and laptop</h2></div>
    <p>Signed in as ${cloud.user()?.email || "nobody"}. ${STATUS[store.syncStatus()]}</p>
    ${store.syncStatus() === "signin" ? html`<button class="btn main" data-act="account">Sign in again</button>` : html`<button class="btn" data-act="retry">Sync now</button>`}
    <button class="btn quiet" data-act="sign-out">Sign out</button></section>`;
}

/** Shown when signed in, before any data has arrived. */
export const waiting = () => html`<section class="account"><h2>${store.syncStatus() === "waiting" ? "Almost there" : "Getting your data"}</h2>
  <p>${{ waiting: "This account has no data yet. Open the app on your laptop, go to Settings and sign in there with the same email. Then tap Check again.",
    offline: "I can't reach the internet. Check your connection, then try again.", signin: "Please sign in again.",
    error: "Something went wrong while fetching your data. Please try again." }[store.syncStatus()] || "This takes a few seconds."}</p>
  <button class="btn main" data-act="${store.syncStatus() === "signin" ? "account" : "retry"}">${store.syncStatus() === "signin" ? "Sign in" : "Check again"}</button>
  <button class="btn quiet" data-act="sign-out">Sign out</button></section>`;

export const actions = {
  account: () => {
    if (store.isSample() && !cloud.configured()) { location.hash = "settings"; return; }
    if (store.isSample() || store.syncStatus() === "signin") openSheet("Sign in", signInForm());
    else openSheet("Phone and laptop", accountCard());
  },
  "sign-out": async (sure) => {
    const n = store.pendingCount();
    if (n && sure !== "yes") {
      openSheet("Sign out?", html`<p>${n} ${n === 1 ? "change hasn't" : "changes haven't"} been sent yet and would be lost.</p>
        <button class="btn main" data-act="close">Stay signed in</button><button class="btn quiet" data-act="sign-out" data-arg="yes">Sign out anyway</button>`);
      return;
    }
    closeSheet();
    await store.signOut();
    toast("Signed out. Your data was removed from this phone.");
  },
};
export const forms = {
  "sign-in": async ({ email, password }) => {
    try { await store.signIn(email.trim(), password); } catch (e) { return e.message; }
    closeSheet();
  },
};
