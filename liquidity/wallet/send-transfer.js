/* Liquidity wallet: building a transfer of SOL or a token from the connected wallet to another Solana address.
   It only builds and checks; the visitor's own wallet signs and sends it (ofidWallet.signAndSendTransaction),
   so no server ever holds a key or sends money. send-sheet.js is the page around it.

   Uses the page's @solana/web3.js (window.solanaWeb3, passed in as `web3`) for keys, addresses and the
   transaction format. The two token instructions (create the receiver's token account, transfer) are written
   here from the SPL programs' published layouts, so no token library is needed.

   Used by Send (send-sheet.js) and by the Banxa sale (ramp-banxa.js, through wallet.js), so the wallet has one way to
   build, check and simulate a transfer, and one Solana connection per network (connectionFor).

   Exports: NETWORKS, TOKEN_PROGRAM, TOKEN_2022_PROGRAM, ATA_PROGRAM, connectionFor, toRaw, fromRaw, groupAddress,
            readBalance, checkRecipient, buildTransfer, prepareTransfer, transferCheckedData, maxSolRaw, simulate,
            waitForConfirm, explain */

// ---------- settings ----------

/** Where Send talks to Solana. main uses the site's own node address (giddy-key-swaps /api/rpc);
    devnet is the public test network, for trying Send with test SOL only. */
export const NETWORKS = {
  main: { chain: 'solana:mainnet', rpc: () => `${globalThis.GIDDYS_SERVERS.swap}/api/rpc`, explorer: (sig) => `https://solscan.io/tx/${sig}` },
  devnet: { chain: 'solana:devnet', rpc: () => 'https://api.devnet.solana.com', explorer: (sig) => `https://solscan.io/tx/${sig}?cluster=devnet` },
};

/** The page's one Solana connection for a network (made once, shared by Send and the Banxa sale). */
const connections = new Map();
export function connectionFor(web3, netName = 'main') {
  if (!connections.has(netName)) {
    connections.set(netName, new web3.Connection(NETWORKS[netName].rpc(), { commitment: 'confirmed', disableRetryOnRateLimit: true }));
  }
  return connections.get(netName);
}

export const TOKEN_PROGRAM = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';
export const TOKEN_2022_PROGRAM = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb';
export const ATA_PROGRAM = 'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL';
const SYSTEM_PROGRAM = '11111111111111111111111111111111';

const TOKEN_ACCOUNT_SIZE = 165;          // bytes of a plain token account; its rent is what creating one costs
const SOL_ACCOUNT_MIN = 890_880n;        // lamports an empty wallet must keep to stay open (rent-exempt minimum)

// ---------- exact amounts ----------

/** "1,234.5" -> 1234500000n for 6 decimals. null if it isn't a plain number or has more decimals than the token. */
export function toRaw(text, decimals) {
  const clean = String(text ?? '').replace(/[,\s]/g, '');
  if (!/^\d*\.?\d*$/.test(clean) || clean === '' || clean === '.') return null;
  const [whole = '', frac = ''] = clean.split('.');
  if (frac.length > decimals) return null;
  return BigInt((whole || '0') + frac.padEnd(decimals, '0'));
}

/** 1234500000n -> "1234.5" for 6 decimals */
export function fromRaw(raw, decimals) {
  const s = BigInt(raw).toString().padStart(decimals + 1, '0');
  const whole = s.slice(0, s.length - decimals);
  const frac = s.slice(s.length - decimals).replace(/0+$/, '');
  return frac ? `${whole}.${frac}` : whole;
}

/** An address in groups of four, the way people read it back: "7xKX tg2C W87d …" */
export function groupAddress(address) {
  return String(address).match(/.{1,4}/g) || [];
}

// ---------- token accounts ----------

const ataOf = (web3, owner, mint, program) =>
  web3.PublicKey.findProgramAddressSync(
    [owner.toBuffer(), new web3.PublicKey(program).toBuffer(), mint.toBuffer()],
    new web3.PublicKey(ATA_PROGRAM),
  )[0];

/** Which token program owns a mint (plain or Token-2022). */
async function tokenProgramOf(web3, connection, mint) {
  const info = await connection.getAccountInfo(mint);
  if (!info) throw new Error('That token could not be found on this network.');
  const owner = info.owner.toBase58();
  if (owner !== TOKEN_PROGRAM && owner !== TOKEN_2022_PROGRAM) throw new Error('That is not a token this wallet can send.');
  return owner;
}

/** The wallet's balance of a token in its smallest unit (lamports for SOL); 0n when it holds none. */
export async function readBalance({ web3, connection, owner, token }) {
  const key = new web3.PublicKey(owner);
  if (!token.mint) return BigInt(await connection.getBalance(key, 'confirmed'));
  const mint = new web3.PublicKey(token.mint);
  const program = await tokenProgramOf(web3, connection, mint);
  try {
    const { value } = await connection.getTokenAccountBalance(ataOf(web3, key, mint, program), 'confirmed');
    return BigInt(value.amount);
  } catch { return 0n; }   // no token account yet: nothing held
}

// ---------- the address check ----------

/**
 * Checks where the money would go before anything is built.
 * @param {{ web3, connection, from: string, to: string, token: { mint?: string, symbol: string } }} input  no mint = SOL
 * @returns {Promise<{ ok: boolean, error?: string, warnings: string[], address?: string,
 *                     program?: string, needsAccount?: boolean, accountRent?: bigint }>}
 */
export async function checkRecipient({ web3, connection, from, to, token }) {
  const warnings = [];
  let key;
  try { key = new web3.PublicKey(String(to ?? '').trim()); } catch { return { ok: false, error: "That isn't a Solana address. Check it and try again.", warnings }; }
  const address = key.toBase58();
  if (address !== String(to).trim()) return { ok: false, error: "That isn't a Solana address. Check it and try again.", warnings };
  if (address === from) return { ok: false, error: "That's your own address. Enter the other person's wallet address.", warnings };
  if (!web3.PublicKey.isOnCurve(key.toBytes())) return { ok: false, error: "That address isn't a personal wallet, so it can't receive this safely.", warnings };

  const info = await connection.getAccountInfo(key);
  if (info) {
    const owner = info.owner.toBase58();
    if (owner === TOKEN_PROGRAM || owner === TOKEN_2022_PROGRAM) return { ok: false, error: "That's a token account, not a wallet address. Ask for their wallet address.", warnings };
    if (owner !== SYSTEM_PROGRAM) warnings.push('This address belongs to a program, not a person. Check it before you send.');
  } else {
    warnings.push("This address hasn't been used yet. Check it with the person before you send.");
  }

  if (!token.mint) return { ok: true, warnings, address };

  const mint = new web3.PublicKey(token.mint);
  const program = await tokenProgramOf(web3, connection, mint);
  const theirs = ataOf(web3, key, mint, program);
  const needsAccount = !(await connection.getAccountInfo(theirs));
  const accountRent = needsAccount ? BigInt(await connection.getMinimumBalanceForRentExemption(TOKEN_ACCOUNT_SIZE)) : 0n;
  return { ok: true, warnings, address, program, needsAccount, accountRent };
}

// ---------- the transfer ----------

/** Create the receiver's token account if it isn't there (the ATA program's "create idempotent", instruction 1). */
function createAccountIx(web3, payer, ata, owner, mint, program) {
  const k = (pubkey, isSigner, isWritable) => ({ pubkey, isSigner, isWritable });
  return new web3.TransactionInstruction({
    programId: new web3.PublicKey(ATA_PROGRAM),
    keys: [
      k(payer, true, true), k(ata, false, true), k(owner, false, false), k(mint, false, false),
      k(new web3.PublicKey(SYSTEM_PROGRAM), false, false), k(new web3.PublicKey(program), false, false),
    ],
    data: Uint8Array.of(1),
  });
}

/** Token "transfer checked" (instruction 12): amount as u64 little-endian, then the mint's decimals. */
export function transferCheckedData(raw, decimals) {
  const data = new Uint8Array(10);
  data[0] = 12;
  new DataView(data.buffer).setBigUint64(1, BigInt(raw), true);
  data[9] = decimals;
  return data;
}

function transferCheckedIx(web3, source, mint, destination, owner, raw, decimals, program) {
  const k = (pubkey, isSigner, isWritable) => ({ pubkey, isSigner, isWritable });
  return new web3.TransactionInstruction({
    programId: new web3.PublicKey(program),
    keys: [k(source, false, true), k(mint, false, false), k(destination, false, true), k(owner, true, false)],
    data: transferCheckedData(raw, decimals),
  });
}

/**
 * Builds the unsigned transfer and reads its network fee.
 * @param {{ web3, connection, from: string, to: string, raw: bigint,
 *           token: { mint?: string, decimals: number }, check: Awaited<ReturnType<typeof checkRecipient>> }} input
 * @returns {Promise<{ tx, feeLamports: bigint, lastValidBlockHeight: number }>}  tx is a version 0 transaction
 */
export async function buildTransfer({ web3, connection, from, to, raw, token, check }) {
  const payer = new web3.PublicKey(from);
  const dest = new web3.PublicKey(to);
  const ixs = [];
  if (!token.mint) {
    ixs.push(web3.SystemProgram.transfer({ fromPubkey: payer, toPubkey: dest, lamports: BigInt(raw) }));
  } else {
    const mint = new web3.PublicKey(token.mint);
    const theirs = ataOf(web3, dest, mint, check.program);
    if (check.needsAccount) ixs.push(createAccountIx(web3, payer, theirs, dest, mint, check.program));
    ixs.push(transferCheckedIx(web3, ataOf(web3, payer, mint, check.program), mint, theirs, payer, raw, token.decimals, check.program));
  }
  const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash('confirmed');
  const message = new web3.TransactionMessage({ payerKey: payer, recentBlockhash: blockhash, instructions: ixs }).compileToV0Message();
  const fee = (await connection.getFeeForMessage(message, 'confirmed')).value;
  return { tx: new web3.VersionedTransaction(message), feeLamports: BigInt(fee ?? 5000), lastValidBlockHeight };
}

/**
 * Checks the address, builds the transfer and runs it on the network without sending it, in that order.
 * @returns {Promise<{ ok: false, error: string } | { ok: true, tx, feeLamports: bigint, lastValidBlockHeight: number,
 *                     check: Awaited<ReturnType<typeof checkRecipient>> }>}
 */
export async function prepareTransfer({ web3, connection, from, to, raw, token }) {
  const check = await checkRecipient({ web3, connection, from, to, token });
  if (!check.ok) return { ok: false, error: check.error };
  const built = await buildTransfer({ web3, connection, from, to: check.address, raw, token, check });
  const refused = await simulate(connection, built.tx);
  if (refused) return { ok: false, error: refused };
  return { ok: true, ...built, check };
}

/** Lamports a SOL send may move and still leave the wallet its fee and its open-account minimum. */
export function maxSolRaw(balanceLamports, feeLamports = 5000n) {
  const left = BigInt(balanceLamports) - BigInt(feeLamports) - SOL_ACCOUNT_MIN;
  return left > 0n ? left : 0n;
}

// ---------- before and after the wallet signs ----------

/** Runs the transfer on the network without sending it, so a failure shows before the wallet asks. -> null or a message */
export async function simulate(connection, tx) {
  const out = await connection.simulateTransaction(tx, { sigVerify: false, replaceRecentBlockhash: true, commitment: 'confirmed' });
  return out.value.err ? explain(out.value.err, out.value.logs) : null;
}

/** Turns Solana's error into words a person can act on. */
export function explain(err, logs = []) {
  const text = `${JSON.stringify(err)} ${(logs || []).join(' ')}`;
  if (/insufficient lamports|InsufficientFundsForRent|Attempt to debit an account but found no record/i.test(text)) return "You don't have enough SOL for this and its network fee.";
  if (/insufficient funds|0x1\b/i.test(text)) return "You don't have that much of this token.";
  if (/AccountNotFound/i.test(text)) return "Your wallet has no SOL yet on this network, so it can't pay the fee.";
  if (/BlockhashNotFound/i.test(text)) return 'The network moved on. Please press Send again.';
  return 'Solana would refuse this transfer. Nothing was sent.';
}

/** Waits for the network to confirm a signature, until the transaction expires. -> 'confirmed' | 'failed' | 'expired' */
export async function waitForConfirm(connection, signature, lastValidBlockHeight, { pause = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  for (;;) {
    const { value: [status] } = await connection.getSignatureStatuses([signature]);
    if (status?.err) return 'failed';
    if (status?.confirmationStatus === 'confirmed' || status?.confirmationStatus === 'finalized') return 'confirmed';
    if ((await connection.getBlockHeight('confirmed')) > lastValidBlockHeight) return 'expired';
    await pause(1500);
  }
}
