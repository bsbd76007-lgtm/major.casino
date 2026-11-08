'use client';

// End-to-end encryption for the messenger, all in the browser: an ECDH P-256
// key pair per device, with AES-GCM keys derived per conversation. The private
// key is created non-extractable and kept in IndexedDB, so page code can use it
// but cannot read it out, and it is never sent anywhere.

const DB = 'major-messenger';
const STORE = 'keys';
const ID = 'device';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function readPair(): Promise<CryptoKeyPair | undefined> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const get = db.transaction(STORE).objectStore(STORE).get(ID);
    get.onsuccess = () => resolve(get.result as CryptoKeyPair | undefined);
    get.onerror = () => reject(get.error);
  });
}

async function writePair(pair: CryptoKeyPair): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(pair, ID);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

const toB64 = (bytes: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes instanceof ArrayBuffer ? bytes : bytes.buffer as ArrayBuffer)));
const fromB64 = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

export async function deviceKeys(): Promise<{ pair: CryptoKeyPair; publicKey: string }> {
  let pair = await readPair();
  if (!pair) {
    pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveKey']);
    await writePair(pair);
  }
  return { pair, publicKey: toB64(await crypto.subtle.exportKey('spki', pair.publicKey)) };
}

async function sharedKey(priv: CryptoKey, peerPublic: string): Promise<CryptoKey> {
  const peer = await crypto.subtle.importKey('spki', fromB64(peerPublic), { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  return crypto.subtle.deriveKey({ name: 'ECDH', public: peer }, priv, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

export async function encryptText(priv: CryptoKey, peerPublic: string, text: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await sharedKey(priv, peerPublic);
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(text));
  return { ciphertext: toB64(data), iv: toB64(iv) };
}

export async function decryptText(priv: CryptoKey, peerPublic: string, ciphertext: string, iv: string) {
  const key = await sharedKey(priv, peerPublic);
  const data = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(iv) }, key, fromB64(ciphertext));
  return new TextDecoder().decode(data);
}

// Both people see the same number. Comparing it outside the app shows that no
// one, the server included, swapped a key in the middle.
export async function safetyNumber(a: string, b: string): Promise<string> {
  const joined = [a, b].sort().join('|');
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(joined));
  const hex = Array.from(new Uint8Array(hash), (x) => x.toString(16).padStart(2, '0')).join('');
  return hex.slice(0, 24).match(/.{4}/g)!.join(' ');
}
