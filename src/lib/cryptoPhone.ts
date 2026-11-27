import crypto from 'crypto';

/**
 * PBKDF2 + HMAC Cryptographic Phone Security Engine
 *
 * 1. Key Derivation: Uses PBKDF2 (100,000 iterations of SHA-256) to derive
 *    cryptographically independent 256-bit keys for AES-256-GCM encryption
 *    and HMAC-SHA256 blind indexing.
 * 2. Blind Indexing (HMAC): Computes a one-way deterministic hash of phone
 *    digits so the database can perform O(1) lookups without exposing raw numbers.
 * 3. AES-256-GCM Encryption:
 *    - `encryptPhone`: Randomized 12-byte IV (`enc:v1:<iv>:<tag>:<ct>`) for `creators.owner_number`.
 *    - `encryptPhoneDeterministic`: Synthetic IV derived from HMAC-SHA256(hmacKey, digits)
 *      for unique/lookup columns (`bot_instances.phone_number`, `referrals.referred_phone`)
 *      so PostgreSQL UNIQUE constraints and `.eq()` queries work natively without exposing digits.
 * 4. Transparent Fallback: Handles legacy unencrypted rows seamlessly.
 */

const PBKDF2_ITERATIONS = 100000;
const AES_KEY_LEN = 32; // 256 bits for AES-256-GCM
const HMAC_KEY_LEN = 32; // 256 bits for HMAC-SHA256

function getMasterSecret(): string {
  return (
    process.env.PHONE_CRYPTO_SECRET ||
    process.env.CLUSTER_SECRET ||
    'saqib_cluster_secure_mesh_2026'
  ).trim();
}

function getSalt(): string {
  return (process.env.PHONE_CRYPTO_SALT || 'sigma_saas_phone_kdf_salt_2026').trim();
}

let cachedMaterialKey = '';
let cachedAesKey: Buffer | null = null;
let cachedHmacKey: Buffer | null = null;

function getDerivedKeys(): { aesKey: Buffer; hmacKey: Buffer } {
  const secret = getMasterSecret();
  const salt = getSalt();
  const materialKey = `${secret}::${salt}`;

  if (cachedMaterialKey === materialKey && cachedAesKey && cachedHmacKey) {
    return { aesKey: cachedAesKey, hmacKey: cachedHmacKey };
  }

  // Derive 64 bytes total: first 32 for AES-256-GCM, next 32 for HMAC-SHA256
  const derived = crypto.pbkdf2Sync(
    secret,
    salt,
    PBKDF2_ITERATIONS,
    AES_KEY_LEN + HMAC_KEY_LEN,
    'sha256'
  );

  cachedMaterialKey = materialKey;
  cachedAesKey = derived.subarray(0, AES_KEY_LEN);
  cachedHmacKey = derived.subarray(AES_KEY_LEN, AES_KEY_LEN + HMAC_KEY_LEN);

  return { aesKey: cachedAesKey, hmacKey: cachedHmacKey };
}

/**
 * Normalizes phone number into clean digits (e.g. 923001234567)
 */
export function normalizePhoneDigits(raw: string): string {
  return String(raw || '').replace(/\D+/g, '');
}

/**
 * Computes deterministic HMAC-SHA256 blind index for fast exact matching
 * without ever decrypting or exposing the phone number in database queries.
 * Returns: `hmac_<64-character-hex>`
 */
export function computePhoneHmac(rawPhone: string): string {
  const digits = normalizePhoneDigits(rawPhone);
  if (!digits) return '';

  const { hmacKey } = getDerivedKeys();
  const hash = crypto.createHmac('sha256', hmacKey).update(digits).digest('hex');
  return `hmac_${hash}`;
}

/**
 * Encrypts a phone number with randomized IV using AES-256-GCM keyed via PBKDF2.
 * Ideal for `creators.owner_number` so duplicate owner numbers look distinct in DB.
 * Format: `enc:v1:<iv_hex>:<authTag_hex>:<cipherText_hex>`
 */
export function encryptPhone(rawPhone: string): string {
  if (String(rawPhone || '').startsWith('enc:v1:')) {
    return String(rawPhone);
  }
  const digits = normalizePhoneDigits(rawPhone);
  if (!digits) return '';

  const { aesKey } = getDerivedKeys();
  const iv = crypto.randomBytes(12); // 96-bit standard IV for GCM
  const cipher = crypto.createCipheriv('aes-256-gcm', aesKey, iv);

  let encrypted = cipher.update(digits, 'utf8', 'hex');
  encrypted += cipher.final('hex');

  const authTag = cipher.getAuthTag();

  return `enc:v1:${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted}`;
}

/**
 * Deterministically encrypts a phone number using SIV (Synthetic IV derived from HMAC-SHA256).
 * Same digits + same key ALWAYS yield the exact same ciphertext, preserving SQL UNIQUE
 * constraints (`bot_instances.phone_number`, `referrals.referred_phone`) while hiding
 * raw digits behind PBKDF2 + HMAC + AES-256-GCM.
 */
export function encryptPhoneDeterministic(rawPhone: string): string {
  if (String(rawPhone || '').startsWith('enc:v1:')) {
    return String(rawPhone);
  }
  const digits = normalizePhoneDigits(rawPhone);
  if (!digits) return '';

  const { aesKey, hmacKey } = getDerivedKeys();
  const iv = crypto.createHmac('sha256', hmacKey).update(digits).digest().subarray(0, 12);
  const cipher = crypto.createCipheriv('aes-256-gcm', aesKey, iv);

  let encrypted = cipher.update(digits, 'utf8', 'hex');
  encrypted += cipher.final('hex');

  const authTag = cipher.getAuthTag();

  return `enc:v1:${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted}`;
}

/**
 * Returns both deterministic encrypted value and raw digits for backward-compatible DB `.in()` lookups.
 */
export function getPhoneLookupValues(rawPhone: string): string[] {
  const digits = normalizePhoneDigits(rawPhone);
  if (!digits) return [];
  const enc = encryptPhoneDeterministic(digits);
  return enc && enc !== digits ? [enc, digits] : [digits];
}

/**
 * Decrypts a phone number encrypted with `encryptPhone` or `encryptPhoneDeterministic`.
 * Backwards-compatible: if stored value is a legacy unencrypted phone number,
 * it returns the clean digits directly.
 */
export function decryptPhone(storedValue: string): string {
  const val = String(storedValue || '').trim();
  if (!val) return '';

  // If not encrypted, return as plaintext (legacy backwards compatibility)
  if (!val.startsWith('enc:v1:')) {
    return normalizePhoneDigits(val);
  }

  try {
    const parts = val.split(':');
    // Format: enc : v1 : ivHex : tagHex : cipherHex
    if (parts.length < 5) return val;

    const iv = Buffer.from(parts[2], 'hex');
    const authTag = Buffer.from(parts[3], 'hex');
    const cipherText = parts[4];

    const { aesKey } = getDerivedKeys();
    const decipher = crypto.createDecipheriv('aes-256-gcm', aesKey, iv);
    decipher.setAuthTag(authTag);

    let decrypted = decipher.update(cipherText, 'hex', 'utf8');
    decrypted += decipher.final('utf8');

    return decrypted;
  } catch {
    return val;
  }
}

/**
 * Masks a phone number for privacy display: e.g. +9230****567
 */
export function maskPhone(phoneOrEncrypted: string): string {
  const decrypted = decryptPhone(phoneOrEncrypted);
  if (!decrypted || decrypted.length < 7) return '+***';

  const prefix = decrypted.slice(0, 4);
  const suffix = decrypted.slice(-3);
  return `+${prefix}****${suffix}`;
}
