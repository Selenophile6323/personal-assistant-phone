// Talks to Supabase: signing in, and sending and fetching changed rows.

import { SUPABASE_KEY, SUPABASE_URL } from "./config.js";

const SESSION = "assistant.session";
const TABLE = "/rest/v1/assistant_records";
const PAGE = 1000;

export class SignedOutError extends Error {}

export const configured = () => Boolean(SUPABASE_URL && SUPABASE_KEY);

function readSession() {
  try { return JSON.parse(localStorage.getItem(SESSION)); } catch { return null; }
}
let session = readSession();
let refreshing = null;

export const user = () => session && { id: session.user_id, email: session.email };

function saveSession(data) {
  session = data && {
    access: data.access_token, refresh: data.refresh_token, user_id: data.user.id, email: data.user.email,
    expires: Date.now() + data.expires_in * 1000,
  };
  if (session) localStorage.setItem(SESSION, JSON.stringify(session));
  else localStorage.removeItem(SESSION);
}

async function request(path, { method = "GET", body, headers = {} } = {}) {
  const res = await fetch(SUPABASE_URL + path, {
    method, headers: { apikey: SUPABASE_KEY, "Content-Type": "application/json", ...headers },
    body: body && JSON.stringify(body), signal: AbortSignal.timeout?.(15000), cache: "no-store",
  });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { /* not JSON, so there is nothing to read */ }
  if (!res.ok) {
    const err = new Error(data?.msg || data?.error_description || data?.message || `Server error ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return data;
}

export async function signIn(email, password) {
  try {
    saveSession(await request("/auth/v1/token?grant_type=password", { method: "POST", body: { email, password } }));
  } catch (e) {
    if (e.status === 400) throw new Error("That email and password don't match. Please try again.");
    if (e.status) throw e;
    throw new Error("Couldn't reach the server. Check your internet and try again.");
  }
}

export async function signOut() {
  const token = session?.access;
  saveSession(null);
  if (token) {
    await request("/auth/v1/logout?scope=local", { method: "POST", headers: { Authorization: `Bearer ${token}` } })
      .catch(() => {});       // already signed out on this phone, which is what matters
  }
}

async function refresh() {
  try {
    saveSession(await request("/auth/v1/token?grant_type=refresh_token",
      { method: "POST", body: { refresh_token: session.refresh } }));
  } catch (e) {
    if (e.status >= 400 && e.status < 500 && e.status !== 429) throw new SignedOutError("Please sign in again.");
    throw e;
  }
}

/** A request as the signed-in person. The sign-in pass lasts an hour and is renewed here. */
async function authed(path, options = {}, retry = true) {
  if (!session) throw new SignedOutError("Please sign in.");
  if (session.expires < Date.now() + 60000) await (refreshing ??= refresh().finally(() => { refreshing = null; }));
  try {
    return await request(path, { ...options, headers: { ...options.headers, Authorization: `Bearer ${session.access}` } });
  } catch (e) {
    if (e.status !== 401 || !retry) throw e;
    session.expires = 0;
    return authed(path, options, false);
  }
}

/** Rows changed since `cursor`, plus the new cursor to use next time. */
export async function pull(cursor) {
  const rows = [];
  // Look back two minutes, in case another device's change was still being written last time.
  let since = cursor ? new Date(Date.parse(cursor) - 120000).toISOString() : "1970-01-01T00:00:00Z";
  for (;;) {
    const page = await authed(`${TABLE}?select=collection,key,value,deleted,updated_at`
      + `&updated_at=gte.${encodeURIComponent(since)}&order=updated_at.asc&limit=${PAGE}`);
    rows.push(...page);
    const last = page.at(-1)?.updated_at;
    if (page.length < PAGE || last === since) break;
    since = last;
  }
  return { rows, cursor: rows.at(-1)?.updated_at || cursor };
}

export async function push(rows) {
  const id = session?.user_id;
  for (let i = 0; i < rows.length; i += 500) {
    await authed(`${TABLE}?on_conflict=user_id,collection,key`, {
      method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
      body: rows.slice(i, i + 500).map((r) => ({ user_id: id, ...r })),
    });
  }
}
