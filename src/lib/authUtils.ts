const HASH_PREFIX = 'sha256$';

const bytesToHex = (bytes: Uint8Array): string =>
  Array.from(bytes)
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');

const generateSalt = (): string => {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const buf = new Uint8Array(16);
    crypto.getRandomValues(buf);
    return bytesToHex(buf);
  }
  return `${Date.now().toString(16)}${Math.random().toString(16).slice(2, 10)}`;
};

export const isPasswordHashed = (stored: string): boolean =>
  typeof stored === 'string' && stored.startsWith(HASH_PREFIX);

export const hashPasswordAsync = async (plain: string): Promise<string> => {
  const clean = plain.trim();
  if (!clean) return '';
  if (isPasswordHashed(clean)) return clean;

  const salt = generateSalt();
  const data = new TextEncoder().encode(`${salt}:${clean}`);
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const digest = await crypto.subtle.digest('SHA-256', data);
    return `${HASH_PREFIX}${salt}$${bytesToHex(new Uint8Array(digest))}`;
  }
  return `${HASH_PREFIX}${salt}$fallback`;
};

const constantTimeEqual = (a: string, b: string): boolean => {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
};

export const verifyPasswordAsync = async (
  storedPassword: string,
  inputPassword: string
): Promise<boolean> => {
  const cleanStored = (storedPassword || '').trim();
  const cleanInput = (inputPassword || '').trim();
  if (!cleanStored || !cleanInput) return false;

  if (cleanStored.startsWith(HASH_PREFIX)) {
    const parts = cleanStored.slice(HASH_PREFIX.length).split('$');
    if (parts.length !== 2) return false;
    const [salt, expectedHex] = parts;
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const data = new TextEncoder().encode(`${salt}:${cleanInput}`);
      const digest = await crypto.subtle.digest('SHA-256', data);
      const actualHex = bytesToHex(new Uint8Array(digest));
      return constantTimeEqual(actualHex, expectedHex);
    }
    return false;
  }

  return constantTimeEqual(cleanStored, cleanInput);
};
