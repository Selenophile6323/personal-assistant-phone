import test from "node:test";
import assert from "node:assert/strict";
import { daysAway, onDay, toIcs, upcoming, when } from "../js/appointments.js";

const A = [{ id: "1", day: "2026-12-19", time: "15:30", title: "Dentist", place: "Clinic" }, { id: "2", day: "2026-12-19", time: null, title: "Parcel" },
  { id: "3", day: "2026-12-10", time: "09:00", title: "Old one" }];
test("upcoming skips the past and is sorted", () => assert.deepEqual(upcoming(A, "2026-12-18").map((a) => a.id), ["2", "1"]));
test("friendly text", () => {
  assert.deepEqual([when(A[0]), when(A[1]), daysAway(A[0], "2026-12-18")], ["3:30 PM", "All day", "Tomorrow"]);
  assert.equal(onDay(A, "2026-12-20").length, 0);
});
test("the calendar file has an alert the day before", () => {
  assert.match(toIcs(A[0]), /DTSTART:20261219T153000[\s\S]*TRIGGER:-P1D/);
  assert.match(toIcs(A[1]), /TRIGGER:-PT15H/);
  assert.match(toIcs({ ...A[0], time: "23:30" }), /DTEND:20261220T003000/);
});
