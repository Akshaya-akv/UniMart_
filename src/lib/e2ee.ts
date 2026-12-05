/**
 * End-to-End Encryption (E2EE) using Web Crypto:
 * - Key Exchange: ECDH (P-256), private key stored strictly on-device
 * - Key Derivation & Integrity: SHA-256 (derives 256-bit AES-GCM key + verifies ciphertext integrity)
 * - Message Cipher: AES-256-GCM with per-message random 96-bit IV
 */

export interface StoredE2EEIdentity {
  publicJwk: JsonWebKey;
  privateJwk: JsonWebKey;
  fingerprint: string;
}

export interface EncryptedPayload {
  ciphertext: string;
  iv: string;
  sha256: string;
  e2ee_v: 1;
}

export interface EncryptedKeyBackup {
  wrapped_private_key: string;
  iv: string;
  salt: string;
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  v: 1;
}

const KEY_STORAGE_PREFIX = 'unimart_e2ee_identity_v1_';
const PBKDF2_ITERATIONS = 120000;
const derivedKeyCache = new Map<string, CryptoKey>();
const pendingRestorePromises = new Map<string, Promise<StoredE2EEIdentity>>();

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return window.btoa(binary);
}

function fromBase64(b64: string): Uint8Array<ArrayBuffer> {
  const binary = window.atob(b64);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function sha256Hex(input: string | Uint8Array): Promise<string> {
  const bytes =
    typeof input === 'string'
      ? new TextEncoder().encode(input)
      : new Uint8Array(input);
  const digest = await window.crypto.subtle.digest('SHA-256', bytes);
  return toHex(new Uint8Array(digest));
}

export async function computePublicFingerprint(publicJwk: JsonWebKey): Promise<string> {
  const canonical = `${publicJwk.kty}:${publicJwk.crv}:${publicJwk.x}:${publicJwk.y}`;
  const hex = await sha256Hex(canonical);
  return hex.slice(0, 24).toUpperCase().match(/.{1,4}/g)?.join(':') || hex.slice(0, 24);
}

export async function computeConversationFingerprint(
  fpA?: string,
  fpB?: string
): Promise<string> {
  if (!fpA || !fpB) return 'SHA256-PENDING';
  const sorted = [fpA, fpB].sort().join('|');
  const hex = await sha256Hex(sorted);
  return hex.slice(0, 16).toUpperCase().match(/.{1,4}/g)?.join('-') || hex.slice(0, 16);
}

export function getStoredE2EEIdentity(uid: string): StoredE2EEIdentity | null {
  const storageKey = `${KEY_STORAGE_PREFIX}${uid}`;
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (raw) {
      const parsed = JSON.parse(raw) as StoredE2EEIdentity;
      if (parsed?.publicJwk && parsed?.privateJwk && parsed?.fingerprint) {
        return parsed;
      }
    }
  } catch {
    // Ignore corrupt storage
  }
  return null;
}

export function storeE2EEIdentityLocally(uid: string, identity: StoredE2EEIdentity): void {
  const storageKey = `${KEY_STORAGE_PREFIX}${uid}`;
  // Clear cached derived keys for this user when identity is stored/restored
  for (const key of derivedKeyCache.keys()) {
    if (key.startsWith(`${uid}:`)) {
      derivedKeyCache.delete(key);
    }
  }
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(identity));
  } catch {
    // Ignore storage quota errors
  }
}

export function registerPendingE2EERestore(
  uid: string,
  promise: Promise<StoredE2EEIdentity>
): Promise<StoredE2EEIdentity> {
  pendingRestorePromises.set(uid, promise);
  return promise.finally(() => {
    if (pendingRestorePromises.get(uid) === promise) {
      pendingRestorePromises.delete(uid);
    }
  });
}

async function deriveKeyWrappingAesKey(
  password: string,
  uid: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations: number
): Promise<CryptoKey> {
  const baseKey = await window.crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(`${password}:${uid}`),
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );

  return window.crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt,
      iterations,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function wrapE2EEIdentityWithPassword(
  identity: StoredE2EEIdentity,
  password: string,
  uid: string
): Promise<EncryptedKeyBackup> {
  const salt = window.crypto.getRandomValues(new Uint8Array(16));
  const iv = window.crypto.getRandomValues(new Uint8Array(12));
  const wrappingKey = await deriveKeyWrappingAesKey(password, uid, salt, PBKDF2_ITERATIONS);

  const encodedPrivate = new TextEncoder().encode(JSON.stringify(identity.privateJwk));
  const wrappedBuffer = await window.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    wrappingKey,
    encodedPrivate
  );

  return {
    wrapped_private_key: toBase64(new Uint8Array(wrappedBuffer)),
    iv: toBase64(iv),
    salt: toBase64(salt),
    kdf: 'PBKDF2-SHA256',
    iterations: PBKDF2_ITERATIONS,
    v: 1,
  };
}

export async function unwrapE2EEIdentityWithPassword(
  backup: EncryptedKeyBackup,
  publicJwk: JsonWebKey,
  password: string,
  uid: string
): Promise<StoredE2EEIdentity> {
  const salt = fromBase64(backup.salt);
  const iv = fromBase64(backup.iv);
  const iterations = backup.iterations || PBKDF2_ITERATIONS;
  const wrappingKey = await deriveKeyWrappingAesKey(password, uid, salt, iterations);

  const plainBuffer = await window.crypto.subtle.decrypt(
    { name: 'AES-GCM', iv },
    wrappingKey,
    fromBase64(backup.wrapped_private_key)
  );

  const privateJwk = JSON.parse(new TextDecoder().decode(plainBuffer)) as JsonWebKey;
  const fingerprint = await computePublicFingerprint(publicJwk);
  return { publicJwk, privateJwk, fingerprint };
}

export async function ensureUserE2EEKeys(uid: string): Promise<StoredE2EEIdentity> {
  const pending = pendingRestorePromises.get(uid);
  if (pending) {
    try {
      return await pending;
    } catch {
      // Fall through to local/new key check if restore failed
    }
  }

  const existing = getStoredE2EEIdentity(uid);
  if (existing) {
    return existing;
  }

  const keyPair = await window.crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    ['deriveBits']
  );

  const publicJwk = await window.crypto.subtle.exportKey('jwk', keyPair.publicKey);
  const privateJwk = await window.crypto.subtle.exportKey('jwk', keyPair.privateKey);
  const fingerprint = await computePublicFingerprint(publicJwk);

  const identity: StoredE2EEIdentity = { publicJwk, privateJwk, fingerprint };
  storeE2EEIdentityLocally(uid, identity);
  return identity;
}

export async function deriveChatAesKey(
  myUid: string,
  peerPublicJwk: JsonWebKey,
  chatId: string
): Promise<CryptoKey> {
  const cacheKey = `${myUid}:${chatId}:${peerPublicJwk.x}:${peerPublicJwk.y}`;
  const cached = derivedKeyCache.get(cacheKey);
  if (cached) return cached;

  const identity = await ensureUserE2EEKeys(myUid);

  const [myPrivateKey, peerPublicKey] = await Promise.all([
    window.crypto.subtle.importKey(
      'jwk',
      identity.privateJwk,
      { name: 'ECDH', namedCurve: 'P-256' },
      false,
      ['deriveBits']
    ),
    window.crypto.subtle.importKey(
      'jwk',
      peerPublicJwk,
      { name: 'ECDH', namedCurve: 'P-256' },
      false,
      []
    ),
  ]);

  const sharedBits = await window.crypto.subtle.deriveBits(
    { name: 'ECDH', public: peerPublicKey },
    myPrivateKey,
    256
  );

  const sharedBytes = new Uint8Array(sharedBits);
  const contextBytes = new TextEncoder().encode(`:unimart-e2ee-v1:${chatId}`);
  const combined = new Uint8Array(sharedBytes.length + contextBytes.length);
  combined.set(sharedBytes, 0);
  combined.set(contextBytes, sharedBytes.length);

  // SHA-256 key derivation into a 256-bit AES-GCM key
  const aesKeyBytes = await window.crypto.subtle.digest('SHA-256', combined);
  const aesKey = await window.crypto.subtle.importKey(
    'raw',
    aesKeyBytes,
    { name: 'AES-GCM' },
    false,
    ['encrypt', 'decrypt']
  );

  derivedKeyCache.set(cacheKey, aesKey);
  return aesKey;
}

export async function encryptMessage(
  aesKey: CryptoKey,
  plaintext: string,
  senderId: string,
  createdAt: string
): Promise<EncryptedPayload> {
  const iv = window.crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(plaintext);

  const cipherBuffer = await window.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    aesKey,
    encoded
  );

  const ciphertext = toBase64(new Uint8Array(cipherBuffer));
  const ivB64 = toBase64(iv);
  const sha256 = await sha256Hex(`${ciphertext}:${ivB64}:${senderId}:${createdAt}`);

  return {
    ciphertext,
    iv: ivB64,
    sha256,
    e2ee_v: 1,
  };
}

export async function decryptMessage(
  aesKey: CryptoKey,
  payload: {
    ciphertext: string;
    iv: string;
    sha256?: string;
    sender_id: string;
    created_at: string;
  }
): Promise<{ text: string; sha256Verified: boolean }> {
  try {
    let sha256Verified = false;
    if (payload.sha256) {
      const expectedHash = await sha256Hex(
        `${payload.ciphertext}:${payload.iv}:${payload.sender_id}:${payload.created_at}`
      );
      sha256Verified = expectedHash === payload.sha256;
      if (!sha256Verified) {
        return { text: '[Integrity check failed: SHA-256 mismatch]', sha256Verified: false };
      }
    }

    const plainBuffer = await window.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: fromBase64(payload.iv) },
      aesKey,
      fromBase64(payload.ciphertext)
    );

    return {
      text: new TextDecoder().decode(plainBuffer),
      sha256Verified,
    };
  } catch {
    return {
      text: '[Encrypted message — key generated on another device]',
      sha256Verified: false,
    };
  }
}
