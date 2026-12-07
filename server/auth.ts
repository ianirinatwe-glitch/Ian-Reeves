/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { config } from "./config";

/**
 * Verifies a Firebase ID token through the Identity Toolkit REST API, so no
 * extra dependency is needed. Successful lookups are cached briefly.
 */

const CACHE_MS = 5 * 60 * 1000;
const cache = new Map<string, { uid: string; expires: number }>();

export function extractBearerToken(header: string | undefined): string | null {
  if (!header) return null;
  const match = /^Bearer\s+([A-Za-z0-9._-]{20,4096})$/.exec(header.trim());
  return match ? match[1] : null;
}

export async function verifyFirebaseToken(idToken: string): Promise<string | null> {
  const now = Date.now();
  const cached = cache.get(idToken);
  if (cached && cached.expires > now) return cached.uid;

  if (!config.firebaseApiKey) return null;

  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(config.firebaseApiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken }),
        signal: AbortSignal.timeout(8000),
      }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { users?: { localId?: string }[] };
    const uid = data.users?.[0]?.localId;
    if (!uid) return null;

    if (cache.size > 2000) cache.clear();
    cache.set(idToken, { uid, expires: now + CACHE_MS });
    return uid;
  } catch {
    return null;
  }
}
