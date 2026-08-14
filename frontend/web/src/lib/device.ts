/**
 * Stable browser device fingerprint for the web client.
 * Stored in localStorage so it persists across sessions on the same browser.
 */

const DEVICE_ID_KEY = 'zedi_device_id';

function generateId(): string {
  return crypto.randomUUID();
}

export function getDeviceId(): string {
  let id = localStorage.getItem(DEVICE_ID_KEY);
  if (!id) {
    id = generateId();
    localStorage.setItem(DEVICE_ID_KEY, id);
  }
  return id;
}

export function getFingerprint(): string {
  // Lightweight browser fingerprint — not for security, just for device recognition.
  const parts = [
    navigator.userAgent,
    navigator.language,
    screen.width,
    screen.height,
    screen.colorDepth,
    Intl.DateTimeFormat().resolvedOptions().timeZone,
  ].join('|');

  // Simple djb2 hash as a stable short string
  let hash = 5381;
  for (let i = 0; i < parts.length; i++) {
    hash = ((hash << 5) + hash) ^ parts.charCodeAt(i);
  }
  return (hash >>> 0).toString(16);
}

export function getPlatform(): string {
  return 'web';
}
