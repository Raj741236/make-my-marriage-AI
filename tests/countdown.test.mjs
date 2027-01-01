import test from "node:test";
import assert from "node:assert/strict";
import { daysUntilWedding } from "../src/modules/dashboard/utils/countdown.ts";

test("countdown follows calendar days at midnight in India, including leap day", () => {
  const days = (instant) =>
    daysUntilWedding("2028-03-01", "Asia/Kolkata", new Date(instant));
  assert.equal(days("2028-02-28T18:29:59Z"), 2);
  assert.equal(days("2028-02-28T18:30:00Z"), 1);
  assert.equal(days("2028-02-29T18:30:00Z"), 0);
  assert.equal(days("2028-03-01T18:30:00Z"), -1);
});
