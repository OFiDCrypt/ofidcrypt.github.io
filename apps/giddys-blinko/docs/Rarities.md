# Card rarities

One table, `CONFIG.card.rarities` in `src/config.js`, holds everything that depends on a card's rarity. A colour or a timing is changed in one place and every screen follows: the collection drawer, the tags and points text, the reveal glow and sparkles, the frame in the results tray and the gold-to-pearl edge of a face-down card.

| rarity | label | held face down | frame colour | tag / points colour | suspense (ms) |
|---|---|---|---|---|---|
| common | Common | no (flips at the catch) | white | white | 0 |
| uncommon | Uncommon | yes | blueish platinum pearl `0xc4dcf5` | pale pearl blue `#cfe4ff` | 650 |
| rare | Rare | yes | gold `0xf5c542` | gold `#ffd23a` | 1100 |

Each row also has: `order` (rarest last), the reveal `scale` and `hold`, the `aura` glow, `sparkles`, `confetti`, and how the points `slam` down.

## Adding a rarity
1. Add a row to `CONFIG.card.rarities` (copy the nearest one, change `order`, `label`, colours).
2. Give a card in `CONFIG.card.kinds` that `rarity` id. Its drop chance is that card's `weight`.
3. Sounds (`cardFlare` in `src/view/sound.js`) fall back to the rare fanfare for an unknown rarity; add a case there if it needs its own.

The older names `CONFIG.card.rarity`, `CONFIG.card.frame` and `CONFIG.showcase.suspenseMs` are filled in from this table when the config loads; do not edit them. Rarity ids are permanent design ids, like the card ids.
