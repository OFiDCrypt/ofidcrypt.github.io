// assets/js/wallet/shared.js
// Small helpers shared by the wallet core and its providers. No outside libraries.

export const CHAIN = 'solana:mainnet';

const ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

// Bytes -> base58 text (how Solana writes signatures and addresses)
export function base58(bytes) {
    if (typeof bytes === 'string') return bytes;
    const digits = [];
    for (const byte of bytes) {
        let carry = byte;
        for (let i = 0; i < digits.length; i++) {
            carry += digits[i] << 8;
            digits[i] = carry % 58;
            carry = (carry / 58) | 0;
        }
        while (carry) { digits.push(carry % 58); carry = (carry / 58) | 0; }
    }
    let out = '';
    for (const byte of bytes) { if (byte === 0) out += '1'; else break; }
    for (let i = digits.length - 1; i >= 0; i--) out += ALPHABET[digits[i]];
    return out;
}

export function base64ToBytes(b64) {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
}

// Accepts bytes, a base64 string, or a transaction object with serialize()
export function toBytes(tx) {
    if (tx instanceof Uint8Array) return tx;
    if (typeof tx === 'string') return base64ToBytes(tx);
    if (tx && typeof tx.serialize === 'function') return tx.serialize();
    throw new Error('Unknown transaction format');
}
