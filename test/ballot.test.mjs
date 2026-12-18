import { test } from "node:test";
import assert from "node:assert/strict";
import { canonicalEntrants, buildPayload, verifyReveal, drawWinners, tally } from "../src/ballot.mjs";

const entrants = canonicalEntrants([" alice ", "bob", "carol", "", "dave", "erin"]);

test("canonicalEntrants trims, drops blanks, rejects duplicates/empty", () => {
  assert.deepEqual(entrants, ["alice", "bob", "carol", "dave", "erin"]);
  assert.throws(() => canonicalEntrants(["a", "a"]), /duplicate/);
  assert.throws(() => canonicalEntrants([" ", ""]), /empty/);
});

test("draw is deterministic for a given seed and stays inside the entrant list", () => {
  const a = drawWinners(entrants, "0xseed", 2);
  assert.deepEqual(a, drawWinners(entrants, "0xseed", 2));
  assert.equal(a.length, 2);
  assert.ok(a.every((w) => entrants.includes(w)));
  assert.throws(() => drawWinners(entrants, "s", 6), /winner count/);
});

test("honest reveal verifies; swapped winners or entrants fail", () => {
  const payload = buildPayload({ title: "t", entrants, seed: "0xabc", winnerCount: 2 });
  assert.equal(verifyReveal(payload, entrants).ok, true);
  const swapped = { ...payload, winners: [entrants.find((e) => !payload.winners.includes(e)), payload.winners[1]] };
  assert.equal(verifyReveal(swapped, entrants).ok, false);
  assert.equal(verifyReveal(payload, [...entrants.slice(1), "mallory"]).ok, false);
});

test("tally counts winners", () => {
  assert.deepEqual(tally(["a", "b", "a"]), { a: 2, b: 1 });
});
