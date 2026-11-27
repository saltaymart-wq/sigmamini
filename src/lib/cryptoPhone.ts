import crypto from 'crypto';

/**
 * PBKDF2 + HMAC Cryptographic Phone Security Engine
 *
 * 1. Key Derivation: Uses PBKDF2 (100,000 iterations of SHA-256) to derive
 *    cryptographically independent 256-bit keys for AES-256-GCM encryption
 *    and HMAC-SHA256 blind indexing.
 * 2. Blind Indexing (HMAC): Computes a one-way deterministic hash of phone
 *    digits so the database can perform O(1) lookups and duplicate checks
 *    without exposing raw phone numbers.
 * 3. AES-256-GCM Reversible Encryption: Stored in database columns as
 *    `enc:v1:<iv_hex>:<authTag_hex>:<ciphertext_hex>`.
 * 4. Transparent Fallback: Handles legacy unencrypted rows seamlessly.
 */

const PBKDF2_ITERATIONS = 100000;
const AES_KEY_LEN = 32; // 256 bits for AES-256-GCM
const HMAC_KEY_LEN = 32; // 256 bits for HMAC-SHA256

function getMasterSecret(): string {
  return (
    process.env.CLUSTER_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.PHONE_CRYPTO_SECRET ||
    'saqib_cluster_secure_mesh_2026'
  );
}

function getSalt(): string {
  return process.env.PHONE_CRYPTO_SALT || 'sigma_saas_phone_kdf_salt_2026';
}

let cachedAesKey: Buffer | null = null;
let cachedHmacKey: Buffer | null = null;

function getDerivedKeys(): { aesKey: Buffer; hmacKey: Buffer } {
  if (cachedAesKey && cachedHmacKey) {
    return { aesKey: cachedAesKey, hmacKey: cachedHmacKey };
  }

  const secret = getMasterSecret();
  const salt = getSalt();

  // Derive 64 bytes total: first 32 for AES-256-GCM, next 32 for HMAC-SHA256
  const derived = crypto.pbkdf2Sync(
    secret,
    salt,
    PBKDF2_ITERATIONS,
    AES_KEY_LEN + HMAC_KEY_LEN,
    'sha256'
  );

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
 * Reversibly encrypts a phone number using AES-256-GCM keyed via PBKDF2.
 * Uses a unique 12-byte random IV and 16-byte authentication tag per encryption.
 * Format: `enc:v1:<iv_hex>:<authTag_hex>:<cipherText_hex>`
 */
export function encryptPhone(rawPhone: string): string {
  const digits = normalizePhoneDigits(rawPhone);
  if (!digits) return '';

  // If already encrypted, return as-is
  if (String(rawPhone).startsWith('enc:v1:')) {
    return rawPhone;
  }

  const { aesKey } = getDerivedKeys();
  const iv = crypto.randomBytes(12); // 96-bit standard IV for GCM
  const cipher = crypto.createCipheriv('aes-256-gcm', aesKey, iv);

  let encrypted = cipher.update(digits, 'utf8', 'hex');
  encrypted += cipher.final('hex');

  const authTag = cipher.getAuthTag();

  return `enc:v1:${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted}`;
}

/**
 * Decrypts a phone number encrypted with `encryptPhone`.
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
    // Return original string if decipher fails
    return val;
  }
}

/**
 * Masks a phone number for privacy display: e.g. +92 300 •••• 567
 */
export function maskPhone(phoneOrEncrypted: string): string {
  const decrypted = decryptPhone(phoneOrEncrypted);
  if (!decrypted || decrypted.length < 7) return decrypted;

  const prefix = decrypted.slice(0, 4);
  const suffix = decrypted.slice(-3);
  return `+${prefix} •••• ${suffix}`;
}
