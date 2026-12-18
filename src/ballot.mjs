import { createHash, randomBytes } from "node:crypto";

export const sha256Hex = (s) => createHash("sha256").update(s, "utf8").digest("hex");
export const toHex = (s) => "0x" + Buffer.from(s, "utf8").toString("hex");
export const fromHex = (h) => Buffer.from(h.replace(/^0x/, ""), "hex").toString("utf8");
export const randomHex32 = () => "0x" + randomBytes(32).toString("hex");

/** Canonical entrant list: trimmed, non-empty, order preserved, duplicates rejected. */
export function canonicalEntrants(lines) {
  const entrants = lines.map((l) => String(l).trim()).filter(Boolean);
  if (entrants.length === 0) throw new Error("entrant list is empty");
  if (new Set(entrants).size !== entrants.length) throw new Error("duplicate entrants are not allowed");
  return entrants;
}
export const entrantsHash = (entrants) => sha256Hex(entrants.join("\n"));

/**
 * Deterministic draw: rank entrants by sha256(seed + ":" + entrant).
 * Anyone with the revealed seed and the published entrant list gets the same winners,
 * so the operator cannot swap winners after sealing the seed.
 */
export function drawWinners(entrants, seed, count) {
  if (!Number.isInteger(count) || count < 1 || count > entrants.length)
    throw new Error(`winner count must be 1..${entrants.length}`);
  return [...entrants]
    .map((name) => ({ name, rank: sha256Hex(`${seed}:${name}`) }))
    .sort((a, b) => (a.rank < b.rank ? -1 : 1))
    .slice(0, count)
    .map((x) => x.name);
}

export function buildPayload({ title, entrants, seed, winnerCount }) {
  return {
    app: "sealed-ballot-box",
    version: 1,
    title,
    entrantsHash: entrantsHash(entrants),
    entrantCount: entrants.length,
    seed,
    winnerCount,
    winners: drawWinners(entrants, seed, winnerCount),
  };
}

/** Verify a revealed payload against the public entrant list. Returns a report object. */
export function verifyReveal(payload, entrants) {
  const checks = {
    entrantsHashMatches: payload.entrantsHash === entrantsHash(entrants),
    entrantCountMatches: payload.entrantCount === entrants.length,
    winnersAreEntrants: payload.winners.every((w) => entrants.includes(w)),
    winnersMatchSeedDraw:
      JSON.stringify(payload.winners) ===
      JSON.stringify(drawWinners(entrants, payload.seed, payload.winnerCount)),
    noDuplicateWinners: new Set(payload.winners).size === payload.winners.length,
  };
  return { ok: Object.values(checks).every(Boolean), checks, winners: payload.winners };
}

export function tally(winners) {
  const counts = {};
  for (const w of winners) counts[w] = (counts[w] ?? 0) + 1;
  return counts;
}
