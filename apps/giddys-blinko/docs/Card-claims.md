# Card claims (placeholder)

Nothing here is connected to a server or a chain. It only fixes the shape of what a server would receive, so the game never needs to change when one exists.

**What the game does today.** When a round ends with at least one card caught, the game raises a `card_claim` event on the host bridge (`bridge.emit('card_claim', tick, claim)`). The host can listen for it; nothing else happens.

**The claim** (built by `GB.CardClaim.build` in `src/core/cardClaim.js`):

| Field | Meaning |
| --- | --- |
| `schema` | `giddys-blinko.card-claim/1` |
| `claimId` | account + level + seed + ticks. The same round always gives the same id, so a resend cannot claim twice |
| `account` | the player's id, `guest` when signed out (a guest should not be allowed to claim) |
| `replay` | seed and drop log, so the server can replay the round with `Replay.verify` before it hands anything out |
| `claimedResult` | what the phone says happened, for the server to compare with its own replay |
| `cards[]` | one per card caught: `index`, `kind`, `rarity`, `serial`, `mint`, `status` |

**IDs.** `kind` (`bahbreh`, `armoured`, `laine`) is the permanent design id and already exists. `serial` (this copy's number within a fixed supply) and `mint` (the Solana mint address) are empty on the phone and filled in by the server. `status` goes `pending` -> `claimed` -> `minted`.

**Still to decide.** Supply per rarity, who runs the server (Railway, with the points engine), whether guests can claim, and how a claim waits while the player is offline.
