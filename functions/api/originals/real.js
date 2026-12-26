// Cloudflare Pages: GET /api/originals/real
//
// The real Golden Giddy (the one of one, Solana's main network) for the Cards page's Originals section: who holds it and the name in
// its Metaplex metadata. Read only, public facts only, no keys. Asked from here so the page needs no node of its own; each public
// main network node is tried in turn, since Solana's own often turns callers away. The answer is kept for a minute at the edge.
// GitHub Pages never runs this file, so www.ofidcrypt.com (main, site-beta) is unchanged.

export const RPCS = ['https://solana-rpc.publicnode.com', 'https://api.mainnet-beta.solana.com'];
export const REAL = {
  mint: 'J8yoqYQsa4F64gVU3htcU1LAT5Ca9d1VqYYPfgiiDpPh',
  meta: '8PjerbAiaZwYpruvxtYJYwh1Nnxr8UxXNHhmtfu2szJv',   // its metadata address: the PDA of ("metadata", the metadata program, the mint)
};
const CACHE_SECONDS = 60;

const json = (status, body) => new Response(JSON.stringify(body), {
  status,
  headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': status === 200 ? `public, max-age=${CACHE_SECONDS}` : 'no-store', 'X-Robots-Tag': 'noindex' },
});

async function call(method, params, fetcher) {
  const said = [];
  for (const rpc of RPCS) {
    try {
      const res = await fetcher(rpc, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) });
      if (!res.ok) throw new Error(new URL(rpc).host + ' ' + method + ' ' + res.status);
      const j = await res.json();
      if (j.error) throw new Error(new URL(rpc).host + ' ' + method + ' ' + (j.error.message || 'rpc error'));
      return j.result;
    } catch (e) { said.push(e.message); }   // the next node
  }
  throw new Error(said.join('; ') || 'no node');
}

/** The holder's wallet, or null when no account holds the one token. */
export async function holderOf(fetcher = fetch) {
  const r = await call('getTokenLargestAccounts', [REAL.mint, { commitment: 'confirmed' }], fetcher);
  const acct = (r && r.value || []).find((a) => a.amount === '1');
  if (!acct) return null;
  const i = await call('getAccountInfo', [acct.address, { encoding: 'jsonParsed', commitment: 'confirmed' }], fetcher);
  return (i && i.value && i.value.data && i.value.data.parsed && i.value.data.parsed.info && i.value.data.parsed.info.owner) || null;
}

/** The name in its metadata: a 4-byte length at byte 65, then up to 32 bytes. */
export async function nameOf(fetcher = fetch) {
  const i = await call('getAccountInfo', [REAL.meta, { encoding: 'base64', commitment: 'confirmed', dataSlice: { offset: 65, length: 36 } }], fetcher);
  if (!i || !i.value) return null;
  const raw = Uint8Array.from(atob(i.value.data[0]), (c) => c.charCodeAt(0));
  if (raw.length < 4) return null;
  const len = Math.min(32, raw[0] | (raw[1] << 8));
  return new TextDecoder().decode(raw.slice(4, 4 + len)).replace(/\0+$/, '').trim() || null;
}

export async function onRequestGet() {
  try {
    const [holder, name] = await Promise.all([holderOf(), nameOf().catch(() => null)]);
    return json(200, { network: 'mainnet', mint: REAL.mint, holder, name });
  } catch (e) {
    return json(502, { error: 'unreachable', reason: String(e && e.message || e).slice(0, 240) });   // which node said what, no secrets here
  }
}
