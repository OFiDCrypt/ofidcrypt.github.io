/* liquidity/address-check/trusted-addresses.js
   The list of Solana addresses that really belong to Giddy's and OFiDCrypt: our wallets and our token contracts.
   The address checker (address-check.js, giddys.ca/tokens "Check an address") compares a pasted address with this list.

   Where it came from: the "Validate Address" box on the original site's token pages (onegiddy.html, bouncyball.html and
   cadg.html, which now forward to giddys.ca/tokens). Those three pages each kept their own copy; this is the one copy now.
   The Devnet test mints were added Dec 28, 2026 from the tokens page's "For developers" panel, so a test mint is named as a
   test token and not called a stranger's address. The Devnet test swap wallet and our tUSDC mint were added Dec 29, 2026 on
   Madden's ask ("Add the devnet wallet address and token address to the checker"). The offline sends fee wallet was added
   Jan 2, 2027 (Madden, Jan 1: "Yes to all"): giddy-key-swaps offlineSends/ pays the network fee and new token accounts for
   offline in-person test sends from it (GET api.giddys.ca/api/offline-sends/info shows the same address).

   To add or change an address: edit this list only, and keep the tokens page's own addresses (tokens.html) the same.
   cloudflare/address-check.test.mjs checks that every contract and test mint on the tokens page is in this list.

   Each entry:
     address  the exact base58 address (Solana addresses are case-sensitive)
     kind     'wallet' | 'contract' | 'test' | 'test-wallet'   (test kinds = Devnet only, no money value)
     name     what the checker shows after "Match:"                                                                     */

export const TRUSTED = Object.freeze([
  // ---------- our wallets ----------
  { address: 'BaRKpuXPDtr5XUsvS52ihd189BXDJe7BYt1nS9zRAJ5', kind: 'wallet', name: 'Community wallet (donations)' },
  { address: 'DjEttUjqtTFS2kVsZtyac1FZCjKTekJ2tHSFua97sbXC', kind: 'wallet', name: 'Developer wallet' },
  { address: 'H5BFAKChmjddYr7GpV2AE7cg4nGWcg2CoVVpecaLFXqc', kind: 'wallet', name: 'Gifting wallet (rewards and marketing, and GIDDY Gold\u2019s permanent delegate)' },

  // ---------- our token contracts (Solana main network) ----------
  { address: 'GsKuLQsKCEnfQxuk4icTEQjc11Av8WiqW31CxZqZpump', kind: 'contract', name: 'Bouncy Ball (e\u{1D54F}PB) contract' },
  { address: '8kQzvMELBQGSiFmrXqLuDSpYVLKkNoXE4bUQCC14wj3Z', kind: 'contract', name: 'GIDDY (GIDDY Dollar) contract' },
  { address: 'CADGKVBTfVqcTaTAFko4P6Vd5ZMMr7tXYs5Sn1GyLoyu', kind: 'contract', name: 'CADG (GIDDY Gold) contract' },

  // ---------- Devnet test mints (no money value; tokens page, "For developers") ----------
  { address: '4DKNnRZQ8Hb3GgPoSLK8tx9L6pEKHoevdo7AzNisw5Tz', kind: 'test', name: 'GIDDY Dollar (Test) on Devnet' },
  { address: 'CpATU5ny4YBCWP4AkGY1uB5bVVbWmVqA5nUgetSiGA62', kind: 'test', name: 'GIDDY Gold (Test) on Devnet' },
  { address: 'Ah3GpxM3DB37ByJ9G6BYC3GET63yna4zxSdT3QpZKDzb', kind: 'test', name: 'Bouncy Ball (Test) on Devnet' },
  // Our own test USDC (tUSDC), minted by the points engine Dec 28, 2026 for Demo mode swaps (giddy-key-swaps TEST_USDC_MINT)
  { address: '12X6dGxFt7Wc68xHD8bVSC7BFY6GajU8Nage5MWeAdKd', kind: 'test', name: 'tUSDC (Giddy\u2019s test USDC) on Devnet' },

  // ---------- Devnet test wallet (giddy-key-swaps testSwap: pays out Demo mode test swaps) ----------
  { address: '8rpGe7n2ua9jBRKMnrYWwkUGXedazosH1HXZ2JXmeTLx', kind: 'test-wallet', name: 'Devnet test swap wallet' },
  // ---------- Devnet offline sends fee wallet (giddy-key-swaps offlineSends: pays fees on offline in-person test sends) ----------
  { address: 'DKVM1dGZiVPW1sy9d3VzReHyKQaA27sDjiDrNUb4dP7f', kind: 'test-wallet', name: 'Offline sends fee wallet (test network)' },
].map(Object.freeze));
