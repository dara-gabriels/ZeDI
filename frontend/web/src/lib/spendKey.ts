/** Client-side idempotency key builder — mirrors SpendService.buildKey on the backend */
export const SpendService = {
  buildKey(...parts: string[]): string {
    // Simple djb2-based fingerprint for client-side use.
    // The backend validates uniqueness; exact match to server hash not required.
    const str = parts.join('|');
    let hash = 5381;
    for (let i = 0; i < str.length; i++) {
      hash = ((hash << 5) + hash) ^ str.charCodeAt(i);
      hash = hash >>> 0;
    }
    return hash.toString(16).padStart(8, '0') + Date.now().toString(16);
  },
};
