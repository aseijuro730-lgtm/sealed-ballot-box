# Sealed Ballot Box

Verifiable giveaway / undian reveals sealed with the **Shutter API** (threshold
encryption, time trigger, Gnosis mainnet or Chiado testnet).

A giveaway operator seals the draw **before** entries close and publishes only
the ciphertext. After the reveal time, anyone can fetch the decryption key
from Shutter and check that the winners are exactly the deterministic draw
from the sealed seed and the published entrant list. The operator cannot swap
winners after seeing who entered, and entrants do not have to trust a
screenshot of a randomizer.

## How it works

1. Operator writes `entrants.txt` (one entrant per line) and runs `seal`.
   The tool registers a time-trigger identity with the Shutter API (free; the
   API account submits the registry transaction), draws winners
   deterministically as `sha256(seed + ":" + entrant)` ranking, and encrypts
   `{seed, winners, entrantsHash}` locally with `@shutter-network/shutter-sdk`.
   Plaintext never leaves the operator's machine.
2. Operator publishes `ballot.json` (ciphertext, identity, reveal time,
   entrants hash) plus the entrant list, e.g. in the giveaway post.
3. After `revealAt`, anyone runs `reveal`. It fetches the decryption key from
   the Shutter API, decrypts locally, and verifies: entrants hash matches,
   winners are entrants, no duplicates, and winners equal the seed draw
   recomputed from the published list. Exit code 2 if any check fails.

## Quick start

```bash
npm install
npm test          # offline unit tests (draw, verification, tamper cases)
npm run demo      # LIVE Gnosis mainnet: seal 3 winners, reveal after 90s, verify
```

Real draw:

```bash
node src/cli.mjs seal --entrants entrants.txt --winners 3 \
  --reveal-at 2026-12-21T12:00:00Z --title "December giveaway" --out ballot.json
# publish ballot.json + entrants.txt now
node src/cli.mjs reveal --ballot ballot.json --entrants entrants.txt --wait
```

`--network chiado` uses the Chiado testnet API instead of Gnosis mainnet.
`SHUTTER_API_KEY` (optional) is read from the environment for higher rate
limits and is never printed. Without a key, Gnosis mainnet allows
5 identity registrations / 24h per IP (per the shutter-api README).

A static verifier page is in `docs/index.html` (paste a ballot, it fetches the
decryption key and calls the API's `decrypt_commitment` endpoint). The CLI is
the reference verifier because it decrypts locally.

## Live evidence (2026-12-18, Gnosis mainnet)

`evidence/demo-ballot.json` + `evidence/demo-log.txt`: sealed 3 winners from
8 example entrants at 12:14:35 UTC, reveal 12:16:07 UTC, registry tx
`0x1bb2da4d4b5340bba43ebc753ce40a08d05b00854565e7c4b762a742b809fb0e`,
identity `0x22a88a9bdd57d303d20440b669babef4e9c2c6c886f5cdf97a95bf25096e6ec4`.
Reveal decrypted locally and all five verification checks passed
(winners: alice.example, grace.example, dave.example). Re-run it yourself:

```bash
node src/cli.mjs reveal --ballot evidence/demo-ballot.json --entrants examples/entrants.txt
```

## Operator findings from building this (2026-12-18)

- **SDK preimage trap:** `encryptData(msg, identityPreimage, eonKey, sigma)`
  must receive the 32-byte `identity` from `get_data_for_encryption`, **not**
  the `epoch_id` field. `epoch_id` is already the hashed P1 point; passing it
  double-hashes and the released decryption key cannot open the ciphertext
  (`Invalid padding length`, API `decrypt_commitment` returns HTTP 500).
  Verified by encrypting to a released identity both ways: `identity` opens,
  `epoch_id` does not. The docs' example preimage length invites this mistake.
- **Response envelope:** live API responses wrap payloads in `{ "message": { … } }`,
  which the docs examples do not show.
- **Endpoint paths moved:** old `/api/register_identity` 308-redirects to
  `/api/time/register_identity` (same for the other time endpoints);
  `decrypt_commitment` stayed at `/api/decrypt_commitment`.
- **SDK packaging:** `@shutter-network/shutter-sdk@0.0.2` ESM entry throws
  `Dynamic require of "fs" is not supported` under Node; loading its CJS entry
  via `createRequire` works. See `src/shutter.mjs`.

## Limitations (honest)

- The Shutter API is early-stage (its own disclaimer); do not seal
  high-value outcomes with it yet. Registration goes through the API's
  account, so identity derivation depends on that account address; a
  self-registered registry path is future work.
- This proves the winners match the sealed seed + published list. It does
  not prove the entrant list itself was complete/fair — publish the list
  (and its hash, inside `ballot.json`) before sealing, ideally timestamped
  in a public post.
- No operator UI/hosting yet; CLI + static page only. No adoption evidence
  yet — this is a working test an operator can adopt, not a deployed service.

## Layout

- `src/ballot.mjs` — entrant canonicalisation, deterministic draw, verification, tally
- `src/shutter.mjs` — Shutter API client + local encrypt/decrypt
- `src/cli.mjs` — `seal` / `reveal` commands
- `test/ballot.test.mjs` — offline tests incl. swapped-winner and swapped-entrant tamper cases
- `examples/entrants.txt`, `evidence/` — demo inputs and live mainnet run record
- `docs/index.html` — static verifier page; `DECISION-MEMO.md` — operator decision memo

MIT licensed.
