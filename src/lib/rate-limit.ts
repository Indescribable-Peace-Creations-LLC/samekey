import { asNumberRequired, sql } from "./db";

const WINDOW_MS = 60_000;

export async function hitRateLimit(
  bucket: string,
  ip: string,
  limit: number,
): Promise<{ allowed: boolean; retryAfter: number }> {
  const windowStart = new Date(Math.floor(Date.now() / WINDOW_MS) * WINDOW_MS).toISOString();
  const rows = await sql<{ count: unknown }>(
    `INSERT INTO rate_limits (bucket, ip, window_start, count)
     VALUES ($1, $2, $3::timestamptz, 1)
     ON CONFLICT (bucket, ip, window_start)
     DO UPDATE SET count = rate_limits.count + 1
     RETURNING count`,
    [bucket, ip, windowStart],
  );
  const count = asNumberRequired(rows[0]?.count ?? 1);
  if (count > limit) {
    const retryAfter = Math.max(
      1,
      Math.ceil((Math.floor(Date.now() / WINDOW_MS) * WINDOW_MS + WINDOW_MS - Date.now()) / 1000),
    );
    return { allowed: false, retryAfter };
  }
  return { allowed: true, retryAfter: 0 };
}

export const LICENSE_RATE_LIMIT = 60;
export const LOGIN_RATE_LIMIT = 20;
