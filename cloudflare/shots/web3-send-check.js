// Runs the wallet's SOL Send build steps in a real browser with the page's own @solana/web3.js 1.95.8 (the same unpkg file wallet.html
// loads), old way (web3's SystemProgram.transfer) and new way (send-transfer.js solTransferData), and prints which step throws.
// No network call to Solana: the blockhash is a made-up one. Run by .github/workflows/web3-send-check.yml (never merged).
const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.setContent('<html><body></body></html>');
  await page.addScriptTag({ url: 'https://unpkg.com/@solana/web3.js@1.95.8/lib/index.iife.min.js' });
  const out = await page.evaluate(() => {
    const web3 = window.solanaWeb3, r = {};
    const from = new web3.PublicKey('H7Y27MGoWa3MBUyvgcv1KNVbLPv1b5NEpiHZdnhwAo6C'), to = new web3.PublicKey('9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM');
    const blockhash = 'EETubP5AKHgjPAhzPAFcb8BAY1hMH639CWCFTqi3hq1k';
    const compile = (ix) => new web3.VersionedTransaction(new web3.TransactionMessage({ payerKey: from, recentBlockhash: blockhash, instructions: [ix] }).compileToV0Message()).serialize().length;
    try { const ix = web3.SystemProgram.transfer({ fromPubkey: from, toPubkey: to, lamports: BigInt(1000000000) }); r.oldIx = 'ok'; try { r.oldCompile = compile(ix); } catch (e) { r.oldCompile = 'THROWS ' + e.message; } } catch (e) { r.oldIx = 'THROWS ' + e.message; }
    try {
      const data = new Uint8Array(12); const v = new DataView(data.buffer); v.setUint32(0, 2, true); v.setBigUint64(4, 1000000000n, true);
      const ix = new web3.TransactionInstruction({ programId: new web3.PublicKey('11111111111111111111111111111111'), keys: [{ pubkey: from, isSigner: true, isWritable: true }, { pubkey: to, isSigner: false, isWritable: true }], data });
      r.newIx = 'ok'; try { r.newCompile = compile(ix); } catch (e) { r.newCompile = 'THROWS ' + e.message; }
    } catch (e) { r.newIx = 'THROWS ' + e.message; }
    try { r.oldNumber = compile(web3.SystemProgram.transfer({ fromPubkey: from, toPubkey: to, lamports: 1000000000 })); } catch (e) { r.oldNumber = 'THROWS ' + e.message; }
    const mint = new web3.PublicKey('So11111111111111111111111111111111111111112'), prog = new web3.PublicKey('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA'), ata = new web3.PublicKey('ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL');
    try { r.ataBuffer = web3.PublicKey.findProgramAddressSync([to.toBuffer(), prog.toBuffer(), mint.toBuffer()], ata)[0].toBase58(); } catch (e) { r.ataBuffer = 'THROWS ' + e.message; }
    try { r.ataBytes = web3.PublicKey.findProgramAddressSync([to.toBytes(), prog.toBytes(), mint.toBytes()], ata)[0].toBase58(); } catch (e) { r.ataBytes = 'THROWS ' + e.message; }
    try { const d = new Uint8Array(10); d[0] = 12; new DataView(d.buffer).setBigUint64(1, 5n, true); d[9] = 6;
      r.tokenCompile = compile(new web3.TransactionInstruction({ programId: prog, keys: [{ pubkey: from, isSigner: false, isWritable: true }, { pubkey: mint, isSigner: false, isWritable: false }, { pubkey: to, isSigner: false, isWritable: true }, { pubkey: from, isSigner: true, isWritable: false }], data: d })); } catch (e) { r.tokenCompile = 'THROWS ' + e.message; }
    return r;
  });
  console.log(JSON.stringify(out));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
