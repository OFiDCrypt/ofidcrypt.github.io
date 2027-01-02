/**
 * FAMILY MODE: the version of Giddy's Blinko that fits Google Play's Families policy (Madden, Dec 30 2026: the Blinko Play app's target
 * age includes children; "I'd rather see if we can alter what's there first than hide it", then "Build the preview").
 *
 * The website never turns this on. The store apps' build (mobile/build-www.js) loads mobile/native/family-build.js, which calls
 * GB.Family.turnOn() before the game starts. Everything the family version changes is listed here, so it can be read, changed or
 * removed in one place; the files below only ask GB.Family.on().
 *
 *   What changes (and where the check is)
 *   - Coins: plain gold and silver star coins, with no money words on them (assets/shared/coins/family/; GB.sharedImages below).
 *     Their names were already Gold coin and Silver coin everywhere a player reads them.
 *   - Ask Giddy: place 'blinko-family' (CONFIG.chat.place below): the server answers game help only, with no token, price, wallet or
 *     shop talk and no links (giddy-key-swaps familyChat.js). The chat opens with a reminder not to share personal details
 *     (WORDS.chatHello), never shows a link chip, and has REPORT under each of Giddy's answers (view/chatScreen.js; Google Play's
 *     AI-Generated Content policy asks for in-app reporting).
 *   - Card swaps: no player names in any swap window, the swap's own messages carry none, and the first window has a safety line
 *     (src/cardSwaps.js, src/offlineSwaps.js). Nearby swaps go by QR codes and the Wi-Fi link only: the Android app has no
 *     Bluetooth plug-in and asks for no Bluetooth or location permission (the plug-in waits in mobile/android-extras/, see its README),
 *     so CabinLink.ble.plugin() is false and FIND NEARBY never shows.
 *   - Crash reports and usage counts to our own server (src/appReports.js) run in every store app, family or not.
 *   - DELETE SOME DATA in the Account drawer (src/dataChoices.js) is in every version.
 *   - Plinko: becomes GIDDY DROP, a timing game (drop the ball into a moving basket) with no prizes, odds or prize cups
 *     (plinko/drop.html, plinko/js/drop.js; src/plinkoBonus.js).
 *     Nothing is counted, so the engine's counted Plinko round (plinko-every-round) never runs here.
 *   - Wallets and NFT cards: no LINK A WALLET, award wallet, Originals page, Golden Giddy or Solana row, and no wallet card from a gift
 *     (strip() below, used by src/engineHost.js on every account it reads: with no wallets, walletCards or award list the account holds
 *     no Original and can't find one; src/host.js hides the Solana row when the account can't link a wallet).
 *   - World builder: no crane button (src/scenes/gameScene.js builderLink()): in the store apps it opened the full website's builder.
 *   - The points engine is told too: engine calls carry X-Edition: family (src/engineHost.js), so it leaves wallets, NFT cards and
 *     crypto items out on its side (points-engine src/editions.js).
 *   - MY EMAIL SIGN-IN in DELETE SOME DATA (every version) asks for a fresh code, then deletes the email from the sign-in service too.
 *   - Names: nobody types a name (Madden, Jan 2 2027, "Yes do it that way": typed names from kids on leaderboards are a Families policy
 *     risk). Giddy picks one from two kid-safe word lists (NAME_WORDS below, giddyName()), with ANOTHER NAME to pick again and no way to
 *     change it once kept. src/engineHost.js asks GB.Family.on() wherever it would ask for a name.
 *   - Parent check and PARENT SETTINGS (Jan 2 2027, Google Play's Families policy; src/parentControls.js): a birth-year step and a
 *     parent PIN before email sign-in and before PARENT SETTINGS (Settings drawer), where an adult turns leaderboards, card swaps and
 *     Ask Giddy on or off. Ask Giddy starts off; leaderboards and card swaps start on.
 *
 *   GB.Family.on()          true in the family version
 *   GB.Family.turnOn()      the store apps' build calls this once, before src/main.js runs (mobile/native/family-build.js)
 *   GB.Family.strip(me)     the engine's /v1/me answer with the wallet and NFT parts taken out (a copy; the original is not changed)
 *   GB.Family.WORDS         the family version's own words (safety lines, the name Giddy picks)
 *   GB.Family.giddyName(r)  a name from NAME_WORDS ("Bouncy Otter"); r: a random number from 0 to 1 (Math.random when left out)
 *   GB.Family.CHAT_PLACE    'blinko-family'
 */
(function (GB) {
  'use strict';

  const CHAT_PLACE = 'blinko-family';
  const COINS = { coinCadg: 'assets/shared/coins/family/coin_gold.webp', coinGiddy: 'assets/shared/coins/family/coin_silver.webp' };
  const WALLET_FIELDS = ['wallets', 'walletCards', 'realCards', 'awardWallet', 'awardCards'];

  const WORDS = Object.freeze({
    // Ask Giddy's first line, in place of the usual hello
    chatHello: 'Hi! I\u2019m Giddy. Ask me anything about playing Blinko. Please don\u2019t share your name, address, school or passwords here.',
    report: 'REPORT',
    reportAsk: { title: 'Report this answer?', body: 'If Giddy said something wrong or not nice, tell us. We read every report to make Giddy better.', ok: 'REPORT', cancel: 'NOT NOW' },   // only when a host passes ChatScreen a confirm
    // under the first card swap window
    swapSafety: 'Only swap with people you know in real life, like friends or family.',
    // the name Giddy picks (src/engineHost.js giddyPicks())
    giddyPicked: name => ({ title: 'Giddy picked your name', body: `Other players see you as ${name}. Keep it, or ask Giddy for another one.`, ok: 'KEEP IT', cancel: 'LATER', alt: { lead: 'NOT QUITE RIGHT?', link: 'ANOTHER NAME' } }),
    pickName: 'LET GIDDY PICK MY NAME',
  });

  // Two short lists of friendly words, so every name is kind, reads well and fits the engine's 20 letters ("Sparkly Hedgehog" is the longest).
  const NAME_WORDS = Object.freeze({
    first: ['Bouncy', 'Sunny', 'Zippy', 'Jolly', 'Lucky', 'Brave', 'Happy', 'Speedy', 'Cosmic', 'Sparkly', 'Dizzy', 'Snappy',
      'Rocket', 'Fuzzy', 'Giggly', 'Mighty', 'Breezy', 'Chirpy', 'Bubbly', 'Starry', 'Nifty', 'Peppy', 'Swift', 'Comet'],
    second: ['Otter', 'Panda', 'Koala', 'Puffin', 'Tiger', 'Bunny', 'Fox', 'Owl', 'Penguin', 'Turtle', 'Hedgehog', 'Dolphin',
      'Llama', 'Beaver', 'Moose', 'Raccoon', 'Kitten', 'Puppy', 'Gecko', 'Seal', 'Sheep', 'Walrus', 'Lemur', 'Badger'],
  });

  /** A name Giddy picks: one word from each list. r (0 to 1) picks both, so a test can ask for a known name. */
  function giddyName(r) {
    const x = typeof r === 'number' ? r : Math.random(), a = NAME_WORDS.first, b = NAME_WORDS.second;
    const i = Math.floor(x * a.length * b.length) % (a.length * b.length);
    return `${a[Math.floor(i / b.length)]} ${b[i % b.length]}`;
  }

  let on = false;

  /** The account with its wallet and NFT parts taken out, and only gifts of the game's own cards. */
  function strip(me) {
    if (!on || !me || typeof me !== 'object') return me;
    const out = Object.assign({}, me);
    WALLET_FIELDS.forEach(f => { delete out[f]; });
    const own = new Set(((GB.CONFIG && GB.CONFIG.card && GB.CONFIG.card.kinds) || []).map(k => k.id));
    if (Array.isArray(out.gifts)) out.gifts = out.gifts.filter(g => g && own.has(g.card) && !g.nft);
    return out;
  }

  function turnOn() {
    if (on) return;
    on = true;
    const C = GB.CONFIG || {};
    if (C.chat) C.chat.place = CHAT_PLACE;
    // CONFIG.card.walletKinds (Golden Giddy) stays: the themes name its picture slot, and the game checks every slot it is given.
    // With strip() the account never holds one or may find one, so the Originals page, the card and its drop never show.
    if (GB.sharedImages) GB.sharedImages = Object.freeze(Object.assign({}, GB.sharedImages, COINS));
  }

  GB.Family = { on: () => on, turnOn, strip, giddyName, WORDS, NAME_WORDS, CHAT_PLACE, _reset: () => { on = false; } };
})(globalThis.GBlinko = globalThis.GBlinko || {});
