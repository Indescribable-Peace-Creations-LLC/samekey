import { cookies } from "next/headers";
import { asNumberRequired, sql } from "./db";
import { hashPassword, randomSlugSuffix, randomToken, sha256Hex, verifyPassword } from "./crypto";
import { isValidEmail, slugFromEmail } from "./http";

export const SESSION_COOKIE = "samekey_session";
const SESSION_DAYS = 30;

export type Seller = {
  id: number;
  email: string;
  slug: string;
};

type SellerRow = {
  id: unknown;
  email: string;
  slug: string;
  password_hash?: string;
};

function cookieSecure(request: Request): boolean {
  const forwarded = request.headers.get("x-forwarded-proto");
  if (forwarded) return forwarded.split(",")[0]?.trim() === "https";
  return new URL(request.url).protocol === "https:";
}

export function sessionCookieHeader(token: string, request: Request, maxAge: number): string {
  const parts = [
    `${SESSION_COOKIE}=${token}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${maxAge}`,
  ];
  if (cookieSecure(request)) parts.push("Secure");
  return parts.join("; ");
}

export function clearSessionCookieHeader(request: Request): string {
  return sessionCookieHeader("", request, 0);
}

function readCookie(request: Request, name: string): string | null {
  const header = request.headers.get("cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const [rawName, ...rest] = part.trim().split("=");
    if (rawName === name) return rest.join("=");
  }
  return null;
}

export async function getSellerFromRequest(request: Request): Promise<Seller | null> {
  const token = readCookie(request, SESSION_COOKIE);
  if (!token) return null;
  return sellerFromToken(token);
}

export async function getSellerFromCookies(): Promise<Seller | null> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  return sellerFromToken(token);
}

async function sellerFromToken(token: string): Promise<Seller | null> {
  const rows = await sql<SellerRow>(
    `SELECT s.id, s.email, s.slug
     FROM sessions sess
     JOIN sellers s ON s.id = sess.seller_id
     WHERE sess.id_hash = $1 AND sess.expires_at > now()`,
    [sha256Hex(token)],
  );
  const row = rows[0];
  if (!row) return null;
  return { id: asNumberRequired(row.id), email: row.email, slug: row.slug };
}

export async function signupSeller(
  emailRaw: string,
  password: string,
): Promise<{ ok: true; seller: Seller; token: string } | { ok: false; error: string; status: number }> {
  const email = emailRaw.trim().toLowerCase();
  if (!isValidEmail(email)) {
    return { ok: false, error: "Enter a valid email address.", status: 400 };
  }
  if (password.length < 8) {
    return { ok: false, error: "Password must be at least 8 characters.", status: 400 };
  }
  const existing = await sql<{ id: unknown }>("SELECT id FROM sellers WHERE email = $1", [email]);
  if (existing[0]) {
    return { ok: false, error: "An account with this email already exists.", status: 409 };
  }
  const passwordHash = await hashPassword(password);
  let slug = slugFromEmail(email, randomSlugSuffix());
  for (let i = 0; i < 5; i += 1) {
    const clash = await sql("SELECT id FROM sellers WHERE slug = $1", [slug]);
    if (!clash[0]) break;
    slug = slugFromEmail(email, randomSlugSuffix());
  }
  const inserted = await sql<SellerRow>(
    `INSERT INTO sellers (email, password_hash, slug)
     VALUES ($1, $2, $3)
     RETURNING id, email, slug`,
    [email, passwordHash, slug],
  );
  const sellerRow = inserted[0];
  const seller = {
    id: asNumberRequired(sellerRow.id),
    email: sellerRow.email,
    slug: sellerRow.slug,
  };
  const token = await createSession(seller.id);
  return { ok: true, seller, token };
}

export async function loginSeller(
  emailRaw: string,
  password: string,
): Promise<{ ok: true; seller: Seller; token: string } | { ok: false; error: string; status: number }> {
  const email = emailRaw.trim().toLowerCase();
  const rows = await sql<SellerRow>(
    "SELECT id, email, slug, password_hash FROM sellers WHERE email = $1",
    [email],
  );
  const row = rows[0];
  const dummyHash =
    "pbkdf2$210000$00000000000000000000000000000000$0000000000000000000000000000000000000000000000000000000000000000";
  const valid = await verifyPassword(password, row?.password_hash ?? dummyHash);
  if (!row || !valid) {
    return { ok: false, error: "Email or password is incorrect.", status: 401 };
  }
  const seller = { id: asNumberRequired(row.id), email: row.email, slug: row.slug };
  const token = await createSession(seller.id);
  return { ok: true, seller, token };
}

async function createSession(sellerId: number): Promise<string> {
  const token = randomToken();
  await sql(
    `INSERT INTO sessions (id_hash, seller_id, expires_at)
     VALUES ($1, $2, now() + ($3 || ' days')::interval)`,
    [sha256Hex(token), sellerId, String(SESSION_DAYS)],
  );
  return token;
}

export async function logoutRequest(request: Request): Promise<void> {
  const token = readCookie(request, SESSION_COOKIE);
  if (!token) return;
  await sql("DELETE FROM sessions WHERE id_hash = $1", [sha256Hex(token)]);
}

export function publicSeller(seller: Seller): { email: string; slug: string } {
  return { email: seller.email, slug: seller.slug };
}
