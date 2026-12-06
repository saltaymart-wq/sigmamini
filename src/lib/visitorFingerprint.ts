const DEVICE_STORAGE_KEY = 'saqib_ref_did';
const DEVICE_COOKIE_KEY = 'saqib_ref_bid';
const CACHED_PROFILE_KEY = 'saqib_ref_profile_v1';

function readCookie(name: string): string {
  if (typeof document === 'undefined') return '';
  try {
    const match = document.cookie.match(new RegExp(`(?:^|;\\s*)${name}=([^;]+)`));
    return match ? decodeURIComponent(match[1]) : '';
  } catch {
    return '';
  }
}

function writeBrowserDeviceCookie(deviceId: string): void {
  if (typeof document === 'undefined' || !deviceId) return;
  try {
    const secure = typeof window !== 'undefined' && window.location.protocol === 'https:' ? '; Secure' : '';
    document.cookie = `${DEVICE_COOKIE_KEY}=${encodeURIComponent(deviceId)}; path=/; max-age=31536000; SameSite=Lax${secure}`;
  } catch {
    // Ignore cookie write failure in strict environments
  }
}

export function getOrCreateClientDeviceId(): string {
  if (typeof window === 'undefined') return '';
  try {
    const fromStorage = window.localStorage.getItem(DEVICE_STORAGE_KEY) || '';
    const fromCookie = readCookie(DEVICE_COOKIE_KEY);
    const existing = /^[a-z0-9_-]{16,64}$/i.test(fromStorage)
      ? fromStorage
      : /^[a-z0-9_-]{16,64}$/i.test(fromCookie)
        ? fromCookie
        : '';

    if (existing) {
      if (fromStorage !== existing) {
        try { window.localStorage.setItem(DEVICE_STORAGE_KEY, existing); } catch {}
      }
      if (fromCookie !== existing) {
        writeBrowserDeviceCookie(existing);
      }
      return existing;
    }

    const bytes = new Uint8Array(16);
    if (window.crypto && typeof window.crypto.getRandomValues === 'function') {
      window.crypto.getRandomValues(bytes);
    } else {
      for (let i = 0; i < bytes.length; i++) {
        bytes[i] = Math.floor(Math.random() * 256);
      }
    }
    const generated = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    try { window.localStorage.setItem(DEVICE_STORAGE_KEY, generated); } catch {}
    writeBrowserDeviceCookie(generated);
    return generated;
  } catch {
    return '';
  }
}

export function persistClientDeviceId(deviceId: string): void {
  if (typeof window === 'undefined' || !deviceId) return;
  try {
    if (/^[a-z0-9_-]{16,64}$/i.test(deviceId)) {
      window.localStorage.setItem(DEVICE_STORAGE_KEY, deviceId);
      writeBrowserDeviceCookie(deviceId);
    }
  } catch {
    // Ignore storage quota / private mode issues
  }
}

export interface CachedReferralSession {
  roundNumber: number;
  deviceId: string;
  participant: {
    username: string;
    opensCount: number;
    verifiedReferralsCount: number;
    liveConnectedCount: number;
    isBanned: boolean;
    banReason?: string;
    createdAt: string;
  };
}

export function readCachedReferralSession(): CachedReferralSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(CACHED_PROFILE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed.roundNumber === 'number' &&
      parsed.participant &&
      typeof parsed.participant.username === 'string'
    ) {
      return parsed as CachedReferralSession;
    }
    return null;
  } catch {
    return null;
  }
}

export function persistCachedReferralSession(session: CachedReferralSession | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!session) {
      window.localStorage.removeItem(CACHED_PROFILE_KEY);
      return;
    }
    window.localStorage.setItem(CACHED_PROFILE_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage quota errors
  }
}

export function getClientBrowserFingerprint(): string {
  if (typeof window === 'undefined') return '';
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    const raw = [
      navigator.language || '',
      navigator.platform || '',
      String(navigator.hardwareConcurrency || ''),
      String(screen?.width || 0),
      String(screen?.height || 0),
      String(screen?.colorDepth || 0),
      tz
    ].join('|');

    // Deterministic non-cryptographic FNV-1a 64-bit style digest paired with server HMAC
    let h1 = 0x811c9dc5;
    let h2 = 0xcbf29ce4;
    for (let i = 0; i < raw.length; i++) {
      const ch = raw.charCodeAt(i);
      h1 ^= ch;
      h1 = Math.imul(h1, 0x01000193);
      h2 ^= ch + i;
      h2 = Math.imul(h2, 0x01000193);
    }
    return ((h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0'));
  } catch {
    return '';
  }
}
