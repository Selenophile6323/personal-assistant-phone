// Builds the plan for a day or a week. This is core/planner.py from the laptop app, in JavaScript.
//
// Times are minutes after midnight (7:00 AM = 420). A time past midnight keeps
// counting up, so 12:30 AM the next night is 1470.

import { addDays, DAY_NAMES, weekday } from "./dates.js";

export const GROUPS = {
  day_job: "Day job", shift: "Evening shift", class: "Class", recording: "Class", travel: "Travel",
  meal: "Meals", ready: "Personal", cook: "Personal", wind: "Personal", free: "Free time", sleep: "Sleep",
};

export const toMin = (hhmm) => { const [h, m] = hhmm.split(":").map(Number); return h * 60 + m; };
export const toHhmm = (min) => {
  const t = ((min % 1440) + 1440) % 1440;
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
};
/** 420 -> "7:00 AM" */
export function fmt(min) {
  const t = ((min % 1440) + 1440) % 1440;
  const h = Math.floor(t / 60);
  return `${h % 12 || 12}:${String(t % 60).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}
export function dur(min) {
  const h = Math.floor(min / 60), m = min % 60;
  return m ? `${h}h ${String(m).padStart(2, "0")}m` : `${h}h`;
}

export const blockKey = (b) => `${b.start}-${b.kind}`;
const hasShift = (sp) => Array.isArray(sp.shift);

/** What a day looks like: day job yes/no and its hours, and the shift. */
export function daySpec(day, cfg) {
  const base = cfg.overrides[day] || cfg.usual_week[weekday(day)];
  return {
    day_job: Boolean(base.day_job),
    dj_start: toMin(base.dj_start || cfg.day_job_hours.start),
    dj_end: toMin(base.dj_end || cfg.day_job_hours.end),
    shift: Array.isArray(base.shift) ? base.shift.map(toMin) : base.shift ?? null,
  };
}

export function wakeTime(sp, cfg) {
  const s = cfg.settings;
  if (sp.day_job) return sp.dj_start - Math.trunc(s.wake_before_day_job_min);
  if (hasShift(sp)) return Math.max(300, Math.min(450, sp.shift[0] - Math.trunc(s.travel_to_min) - 90));
  return 450;
}

export function planDay(day, cfg) {
  const s = cfg.settings, n = cfg.names;
  const sp = daySpec(day, cfg);
  const W = wakeTime(sp, cfg);
  const blocks = [], warnings = [], notes = [];
  const add = (start, end, kind, label) => blocks.push({ start, end, kind, label });

  const djS = sp.dj_start, djE = sp.dj_end;
  const sk = hasShift(sp) ? sp.shift : null;
  const L = sk ? sk[0] - Math.trunc(s.travel_to_min) : null;       // leave home
  const H = sk ? sk[1] + Math.trunc(s.travel_home_min) : null;     // back home
  const late = Boolean(sk && sk[0] <= 1080 && sk[1] >= 1170);

  if (sp.day_job) {
    add(W, W + 20, "ready", "Wake up, water, get ready");
    add(W + 20, djS - 5, "meal", "Breakfast before logging in");
    add(djS, djE, "day_job", `${n.day_job} (${n.day_job_where})`);
    if (660 >= djS && 690 <= djE) add(660, 690, "meal", "Lunch on your 30-min break");
    if (810 >= djS && 825 <= djE) {
      add(810, 825, "meal", late ? "Filling snack on your 1:30 break (no break on shift later)"
        : "Snack and water on your 1:30 break");
    }
    notes.push("Use your 15-min breaks to step away from the screen: water, stretch, a short walk.");
  } else {
    add(W, W + 30, "ready", "Wake up, water, get ready");
    add(W + 30, W + 55, "meal", "Breakfast");
  }

  if (sk) {
    add(L, sk[0], "travel", `Travel to ${n.shift}`);
    add(sk[0], sk[1], "shift", `${n.shift} shift`);
    add(sk[1], H, "travel", "Travel home");
    if (sp.day_job && L < djE) {
      warnings.push(`Travel to ${n.shift} overlaps your ${n.day_job} hours. Check these times.`);
    } else if (sp.day_job && L - djE < 45) {
      warnings.push(`Only ${L - djE} min between logging off and leaving for ${n.shift}. `
        + "Pack your bag and dinner on your lunch break.");
    }
  }
  if (sp.shift === "tbd") {
    warnings.push(`Add your ${n.shift} time for this day (Schedule page) so the plan can work around it.`);
  }

  if (!sp.day_job) {
    if (sk && sk[0] <= 750 && sk[1] >= 810) {
      add(L - 40, L - 10, "meal", "Proper lunch before you leave (no break on shift)");
      add(H + 5, H + 30, "meal", "Late lunch or snack when you get home");
    } else if (sk && L < 780 && H > 750) {
      add(L - 40, L - 10, "meal", "Lunch before you leave");
    } else {
      add(750, 780, "meal", "Lunch");
    }
  }

  if (late) {
    add(L, L + 30, "meal", "Early dinner on the way: eat your packed meal while you travel");
    add(H + 5, H + 20, "meal", "Light snack if hungry (small, it's close to bedtime)");
    notes.push(`No break at ${n.shift}: keep water and something quick to eat in your locker.`);
  } else if (sk && H > 1080 && H < 1290) {
    add(H + 10, H + 40, "meal", "Dinner");
  } else if (sk && sk[0] >= 1110) {
    add(L - 40, L - 10, "meal", "Dinner before you leave");
  } else {
    add(1110, 1140, "meal", "Dinner");
  }

  const classStart = toMin(s.class_start);
  const classEnd = classStart + Math.trunc(s.class_min);
  const missesClass = Boolean(sk && classStart < H && classEnd > L);
  if (!missesClass) add(classStart, classEnd, "class", `${n.class} (live)`);

  if (sp.day_job && !sk && sp.shift !== "tbd") {
    add(djE + 60, djE + 150, "cook", "Cook and prep meals for the busy days");
  }

  const sleepGoal = Math.round(s.sleep_hours * 60);
  const lastEnd = Math.max(...blocks.filter((b) => b.kind !== "meal").map((b) => b.end));
  const nextWake = wakeTime(daySpec(addDays(day, 1), cfg), cfg) + 1440;
  const bed = Math.max(nextWake - sleepGoal, lastEnd + 30);
  add(bed - 30, bed, "wind", "Wind down: shower, screens off");
  const sleep = nextWake - bed;
  if (sleep < sleepGoal - 10) {
    warnings.push(`Short night: ${dur(sleep)} of sleep. Go straight to the wind-down when you get in.`);
  }

  // Free gaps of 75+ minutes (a meal inside another block doesn't count as busy).
  const inside = (b) => blocks.some((o) => o !== b && o.kind !== "meal" && b.start >= o.start && b.end <= o.end);
  const busy = blocks.filter((b) => b.kind !== "meal" || !inside(b)).sort((a, b) => a.start - b.start);
  const gaps = [];
  let cur = W + 60;
  for (const b of busy) {
    if (b.start - cur >= 75) gaps.push([cur, b.start]);
    cur = Math.max(cur, b.end);
  }

  return {
    day, spec: sp, wake: W, leave: L, blocks, warnings, notes, bed, nextWake, sleep, missesClass,
    gaps: gaps.filter((g) => g[1] <= bed - 30), edited: day in cfg.overrides,
  };
}

/** Seven day plans. A class missed for a shift gets a recording slot later in the week. */
export function planWeek(monday, cfg) {
  const week = DAY_NAMES.map((_, i) => planDay(addDays(monday, i), cfg));
  const classLen = Math.trunc(cfg.settings.class_min);
  const recordings = (p) => p.blocks.filter((b) => b.kind === "recording").length;

  week.forEach((p, i) => {
    if (!p.missesClass) return;
    let placed = null;
    // Days with the fewest recordings first, then the earliest.
    const later = [1, 2, 3, 4, 5, 6].map((x) => i + x).filter((j) => j < 7)
      .sort((a, b) => recordings(week[a]) - recordings(week[b]) || a - b);
    for (const j of later) {
      const gap = week[j].gaps.find((g) => g[1] - g[0] >= classLen + 15);
      if (!gap) continue;
      week[j].blocks.push({ start: gap[0], end: gap[0] + classLen, kind: "recording",
        label: `Watch ${DAY_NAMES[i]}'s class recording` });
      gap[0] += classLen + 15;
      placed = DAY_NAMES[j];
      break;
    }
    p.notes.push(placed
      ? `You'll be at ${cfg.names.shift} during class, so watch the recording on ${placed}.`
      : `You'll be at ${cfg.names.shift} during class. No free hour left this week, `
        + "so catch up on the recording early next week.");
  });

  for (const p of week) {
    for (const g of p.gaps) {
      if (g[1] - g[0] >= 75) p.blocks.push({ start: g[0], end: g[1], kind: "free", label: "Free: chores, cooking or rest" });
    }
  }
  return week;
}

/** The day's blocks plus the night's sleep, in time order. */
export function timeline(p) {
  const night = { start: p.bed, end: p.nextWake, kind: "sleep", label: `Sleep, alarm at ${fmt(p.nextWake)}` };
  return [...p.blocks, night].sort((a, b) => a.start - b.start || (a.kind === "meal") - (b.kind === "meal"));
}

/** Today's nudges as [minute, text]. */
export function reminders(p, on, waterEvery) {
  const r = [];
  if (on.wake_up) r.push([p.wake, "Time to get up"]);
  if (on.meals) p.blocks.filter((b) => b.kind === "meal").forEach((b) => r.push([b.start, b.label]));
  if (on.water) for (let t = p.wake + waterEvery; t < p.bed - 59; t += waterEvery) r.push([t, "Drink a glass of water"]);
  if (on.shift_prep && p.leave !== null) {
    if (p.spec.day_job) r.push([675, "Pack your bag and dinner now"]);
    r.push([p.leave - 10, "Leave in 10 min"]);
  }
  if (on.class) p.blocks.filter((b) => b.kind === "class").forEach((b) => r.push([b.start - 10, "Class starts in 10 min"]));
  if (on.bedtime) r.push([p.bed - 30, "Start winding down: shower, screens off"], [p.bed, "Bedtime"]);
  return r.sort((a, b) => a[0] - b[0] || (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0));
}

/** What's on at this minute, and what comes next. */
export function nowAndNext(p, minute) {
  const tl = timeline(p).filter((b) => b.kind !== "free");
  // Prefer the shortest current block, so "Lunch" shows over "Day job".
  const now = tl.filter((b) => b.start <= minute && minute < b.end)
    .sort((a, b) => (a.end - a.start) - (b.end - b.start))[0] || null;
  return { now, next: tl.find((b) => b.start > minute) || null };
}
