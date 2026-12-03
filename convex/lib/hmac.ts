const encoder = new TextEncoder();

function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function importHmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
}

/**
 * Computes an HMAC-SHA256 signature over `${timestamp}.${rawBody}` formatted as `sha256=<hex>`.
 */
export async function signHmacPayload(
  secret: string,
  timestamp: string,
  rawBody: string
): Promise<string> {
  const key = await importHmacKey(secret);
  const mac = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(`${timestamp}.${rawBody}`)
  );
  return `sha256=${toHex(mac)}`;
}

/**
 * Verifies an incoming HMAC-SHA256 signature header with timestamp replay protection.
 */
export async function verifyHmacSignature(
  secret: string,
  timestamp: string | null,
  rawBody: string,
  signatureHeader: string | null,
  maxSkewMs = 5 * 60 * 1000
): Promise<boolean> {
  if (!secret || !timestamp || !signatureHeader) return false;

  const parsedTs = Number(timestamp);
  if (!Number.isFinite(parsedTs)) return false;

  // Accept either Unix seconds or milliseconds
  const tsMs = parsedTs < 1e12 ? parsedTs * 1000 : parsedTs;
  if (Math.abs(Date.now() - tsMs) > maxSkewMs) {
    return false;
  }

  const expected = await signHmacPayload(secret, timestamp, rawBody);
  return constantTimeEqual(expected, signatureHeader.trim());
}
