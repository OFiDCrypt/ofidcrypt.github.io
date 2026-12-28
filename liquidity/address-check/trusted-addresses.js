/* liquidity/address-check/trusted-addresses.js
   The list of Solana addresses that really belong to Giddy's and OFiDCrypt: our wallets and our token contracts.
   The address checker (address-check.js, giddys.ca/tokens "Check an address") compares a pasted address with this list.

   Where it came from: the "Validate Address" box on the original site's token pages (onegiddy.html, bouncyball.html and
   cadg.html, which now forward to giddys.ca/tokens). Those three pages each kept their own copy; this is the one copy now.
   The Devnet test mints were added Dec 28, 2026 from the tokens page's "For developers" panel, so a test mint is named as a
   test token and not called a stranger's address.

   To add or change an address: edit this list only, and keep the tokens page's own addresses (tokens.html) the same.
   cloudflare/address-check.test.mjs checks that every contract and test mint on the tokens page is in this list.

   Each entry:
     address  the exact base58 address (Solana addresses are case-sensitive)
     kind     'wallet' | 'contract' | 'test'   (test = Devnet only, no money value)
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
].map(Object.freeze));
