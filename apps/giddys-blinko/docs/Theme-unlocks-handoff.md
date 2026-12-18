# Card back themes and unlocks: hand-off for the Trip Sheet / points engine team

## The idea
Trip Sheet already sells or unlocks colour themes (seven families: Original gold, Ocean, Emerald, Rose, Violet, Ember, Graphite). Giddy's Blinko has a theme store (the easel button) that shows card back colours in two categories:
- **Classic**: nine Blinko backs (Blinko Original, Royal violet, Lagoon, Sunset, Emerald, Candy, Rose gold, Aurora, Solar).
- **Liquidity UI Partner Palette**: the same seven colour families as Trip Sheet, as card backs.

If a player unlocks a colour in Trip Sheet, the matching Blinko card back should open too. Unlocks live with the account, not the game.

## Who owns what
| Trip Sheet / points engine | Giddy's Blinko |
|---|---|
| Accounts, what each player has unlocked, what it costs or how it is earned | Shows the tiles, lock state and the one in use |
| Remembers the player's choice | Reports the choice and locked taps to the host |
| Decides what a locked tap does (open Trip Sheet's store, show a price) | Lifts and shakes the tile and says "Coming soon" if the host does nothing |

The game never decides who owns what and never talks to a server itself.

## Shared ids
Tile ids are `collection/name`:
- `classic/original` (always open), `classic/royal-violet`, `classic/lagoon`, `classic/sunset`, `classic/emerald`, `classic/candy`, `classic/rose-gold`, `classic/aurora`, `classic/solar`
- `trip-sheet/original`, `trip-sheet/ocean`, `trip-sheet/emerald`, `trip-sheet/rose`, `trip-sheet/violet`, `trip-sheet/ember`, `trip-sheet/graphite`
- `blinko/legacy` (a menu look, not a card back: the original purple menus; on the BLINKO tab; available to everyone for now, whether it is free or unlocked with points comes later with the points engine)

Proposal: Trip Sheet's own theme ids use the same names, so `trip-sheet/ocean` means the same thing in both apps.

## What the host sends and receives (built and tested)
- To the game: `unlockedThemes` and `cardBackTheme` (and `menuTheme: 'legacy'` for `blinko/legacy`) at mount; `game.setThemes({ unlocked, selected })` later; or an iframe `themes` message.
- From the game: `onAction('theme-selected', { id })` (for `blinko/legacy` also `kind: 'menu'` and `selected: true|false`) and `onAction('unlock-theme', { id })` (iframe: `action` messages with `data`).
- Details and examples: INTEGRATION.md, section 6.

## Open questions for the team
1. Are Trip Sheet themes bought, earned with points, or unlocked by level? Does one unlock open both the Trip Sheet colour and the Blinko card back?
2. Can Blinko cards also be unlocked by Blinko play (points earned in the game)? That needs the points engine to hold the balance.
3. Should the Classic collection unlock inside Blinko only, or also be shown in Trip Sheet?
4. Where does the player's choice live (account profile) so it follows them across devices?
5. Partner collections: is "Liquidity UI Partner Palette" the first of several (one per partner app)? If so, each partner gets its own tab and id prefix.

## Still to build on the Blinko side
- Show a price or unlock hint on locked tiles once the engine defines one.
