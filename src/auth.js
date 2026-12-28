const encoder = new TextEncoder();

export const SESSION_COOKIE_NAME = "sc_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days

function toHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function fromHex(hex) {
  if (!hex || hex.length % 2 !== 0) return null;
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    const val = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
    if (Number.isNaN(val)) return null;
    out[i] = val;
  }
  return out;
}

/**
 * Constant-time equality comparison for two equal-length byte arrays.
 */
export function timingSafeEqual(a, b) {
  if (!(a instanceof Uint8Array) || !(b instanceof Uint8Array)) return false;
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

/**
 * Derive a salted PBKDF2-SHA256 hash string for storing a workspace PIN.
 */
export async function hashPin(pin, existingSaltHex = null) {
  const saltBytes = existingSaltHex
    ? fromHex(existingSaltHex)
    : crypto.getRandomValues(new Uint8Array(16));
  if (!saltBytes) throw new Error("Invalid salt");

  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    encoder.encode(String(pin)),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: saltBytes,
      iterations: 100000,
      hash: "SHA-256",
    },
    keyMaterial,
    256
  );
  return `pbkdf2_sha256$${toHex(saltBytes)}$${toHex(new Uint8Array(derivedBits))}`;
}

/**
 * Verify a candidate PIN against a stored hash string in constant time.
 */
export async function verifyPin(pin, storedHash) {
  if (typeof storedHash !== "string" || !storedHash.startsWith("pbkdf2_sha256$")) {
    return false;
  }
  const parts = storedHash.split("$");
  if (parts.length !== 3) return false;
  const [, saltHex, expectedHex] = parts;
  const expectedBytes = fromHex(expectedHex);
  if (!expectedBytes) return false;

  const computed = await hashPin(pin, saltHex);
  const computedHex = computed.split("$")[2];
  const computedBytes = fromHex(computedHex);
  if (!computedBytes) return false;

  return timingSafeEqual(expectedBytes, computedBytes);
}

async function importHmacKey(secret) {
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

export async function createSessionToken(secret, pinVersion = "1") {
  const expiresAt = Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS;
  const payload = `${expiresAt}.${pinVersion}`;
  const key = await importHmacKey(secret);
  const sig = new Uint8Array(
    await crypto.subtle.sign("HMAC", key, encoder.encode(payload))
  );
  return `${payload}.${toHex(sig)}`;
}

export async function verifySessionToken(token, secret, expectedPinVersion = "1") {
  if (!token || !secret) return false;
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  const [expStr, version, sigHex] = parts;
  if (version !== String(expectedPinVersion)) return false;

  const exp = Number.parseInt(expStr, 10);
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) {
    return false;
  }

  const sigBytes = fromHex(sigHex);
  if (!sigBytes) return false;

  const key = await importHmacKey(secret);
  const expectedSig = new Uint8Array(
    await crypto.subtle.sign("HMAC", key, encoder.encode(`${expStr}.${version}`))
  );
  return timingSafeEqual(sigBytes, expectedSig);
}

export function parseCookie(cookieHeader, name) {
  if (!cookieHeader) return null;
  const pairs = cookieHeader.split(";");
  for (const pair of pairs) {
    const idx = pair.indexOf("=");
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    if (key === name) {
      return decodeURIComponent(pair.slice(idx + 1).trim());
    }
  }
  return null;
}

export function buildSessionCookie(token, isHttps) {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    "Path=/",
    `Max-Age=${SESSION_TTL_SECONDS}`,
    "HttpOnly",
    "SameSite=Lax",
  ];
  if (isHttps) parts.push("Secure");
  return parts.join("; ");
}

export function clearSessionCookie(isHttps) {
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    "Path=/",
    "Max-Age=0",
    "HttpOnly",
    "SameSite=Lax",
  ];
  if (isHttps) parts.push("Secure");
  return parts.join("; ");
}
