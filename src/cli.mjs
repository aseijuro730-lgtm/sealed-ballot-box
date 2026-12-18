#!/usr/bin/env node
import { readFileSync, writeFileSync } from "node:fs";
import { canonicalEntrants, buildPayload, verifyReveal, tally, randomHex32 } from "./ballot.mjs";
import { registerIdentity, getEncryptionData, getDecryptionKey, encryptText, decryptText } from "./shutter.mjs";

const args = process.argv.slice(2);
const cmd = args[0];
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const readEntrants = (file) => canonicalEntrants(readFileSync(file, "utf8").split(/\r?\n/));

async function seal() {
  const entrants = readEntrants(opt("entrants"));
  const network = opt("network", "gnosis");
  const revealAt = opt("reveal-at")
    ? Math.floor(new Date(opt("reveal-at")).getTime() / 1000)
    : Math.floor(Date.now() / 1000) + Number(opt("reveal-in-seconds", "3600"));
  if (!Number.isFinite(revealAt) || revealAt <= Math.floor(Date.now() / 1000) + 20)
    throw new Error("reveal time must be at least ~20 seconds in the future");
  const payload = buildPayload({
    title: opt("title", "Sealed Ballot Box draw"),
    entrants,
    seed: opt("seed", randomHex32()),
    winnerCount: Number(opt("winners", "1")),
  });
  const identityPrefix = randomHex32();
  const registration = await registerIdentity(network, revealAt, identityPrefix);
  const encryptionData = await getEncryptionData(network, identityPrefix);
  const ciphertext = await encryptText(JSON.stringify(payload), encryptionData);
  const ballot = {
    app: "sealed-ballot-box", version: 1, network,
    title: payload.title,
    revealAt, revealAtIso: new Date(revealAt * 1000).toISOString(),
    identity: registration.identity, identityPrefix,
    eon: registration.eon, registryTx: registration.tx_hash ?? null,
    entrantsHash: payload.entrantsHash, entrantCount: payload.entrantCount,
    winnerCount: payload.winnerCount, ciphertext,
  };
  const out = opt("out", "ballot.json");
  writeFileSync(out, JSON.stringify(ballot, null, 2) + "\n");
  console.log(JSON.stringify({ sealed: out, ...ballot, ciphertext: ciphertext.slice(0, 42) + "…" }, null, 2));
  console.log("Publish ballot.json + the entrant list now. Winners stay sealed until revealAt.");
}

async function reveal() {
  const ballot = JSON.parse(readFileSync(opt("ballot", "ballot.json"), "utf8"));
  const entrants = readEntrants(opt("entrants"));
  const waitMs = ballot.revealAt * 1000 - Date.now();
  if (waitMs > 0) {
    if (!args.includes("--wait")) throw new Error(`not yet revealable; reveal at ${ballot.revealAtIso} (add --wait to poll)`);
    console.log(`Waiting ${Math.ceil(waitMs / 1000)}s until reveal…`);
    await new Promise((r) => setTimeout(r, waitMs + 3000));
  }
  let key;
  for (let attempt = 1; ; attempt++) {
    try { key = await getDecryptionKey(ballot.network, ballot.identity); break; }
    catch (e) {
      if (!args.includes("--wait") || attempt >= 20) throw e;
      console.log(`Key not released yet (attempt ${attempt}), retrying in 10s…`);
      await new Promise((r) => setTimeout(r, 10000));
    }
  }
  const decryptionKey = key.decryption_key ?? key.decryptionKey;
  const payload = JSON.parse(await decryptText(ballot.ciphertext, decryptionKey));
  const report = verifyReveal(payload, entrants);
  console.log(JSON.stringify({ title: ballot.title, revealAtIso: ballot.revealAtIso,
    identity: ballot.identity, payload, verification: report, tally: tally(report.winners) }, null, 2));
  if (!report.ok) process.exitCode = 2;
}

const usage = `Sealed Ballot Box — verifiable giveaway reveals with the Shutter API

  node src/cli.mjs seal   --entrants entrants.txt --winners 3 --reveal-in-seconds 3600 [--network gnosis|chiado] [--title "..."] [--out ballot.json]
  node src/cli.mjs seal   --entrants entrants.txt --winners 3 --reveal-at 2026-12-21T12:00:00Z
  node src/cli.mjs reveal --ballot ballot.json --entrants entrants.txt [--wait]
`;
try {
  if (cmd === "seal") await seal();
  else if (cmd === "reveal") await reveal();
  else { console.log(usage); process.exitCode = cmd ? 1 : 0; }
} catch (e) { console.error("Error:", e?.message ?? String(e)); process.exitCode = 1; }
