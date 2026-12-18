# Decision memo — should a giveaway operator use Sealed Ballot Box?

Date: 2026-12-18. Audience: small giveaway/undian operators (X, Telegram,
WhatsApp communities) who currently post a randomizer screenshot.

## Problem
Entrants cannot verify a screenshot. The operator can re-roll until a
preferred winner appears, and honest operators still get accused of it.

## What this tool changes
The operator commits to the outcome before entries close: ciphertext +
entrants hash are published up front, Shutter's keypers release the
decryption key only at the reveal time, and the winners are a deterministic
function of the sealed seed and the published list. Verification is one
command anyone can run; tampering with winners or the entrant list fails
the checks (covered by tests).

## Cost / friction
Free at small scale: no wallet, no gas, no API key needed (Gnosis mainnet
free tier: 5 registrations/24h/IP). Operator needs Node.js and must publish
two small files. Entrants need the CLI to verify locally, or the static page.

## Risks
Shutter API is early-stage and registration is via its API account; treat
this as suitable for low/medium-value community giveaways, not high-value
prizes, until the network matures. The tool does not prove the entrant list
was complete — operators should publish the list before sealing.

## Decision an operator can now make
Adopt for the next community giveaway as a pilot (one draw, publish ballot +
list, invite entrants to run `reveal`), or reject if entrants will not verify
and the extra publish step is not worth it. Either way the decision is now
based on a working mainnet test (`evidence/`), not a pitch.

## What would make this production-grade
Self-registered identities (own registry tx), a hosted verifier page with
local decryption, entrant-list timestamping, and one real operator pilot
with adoption numbers.
