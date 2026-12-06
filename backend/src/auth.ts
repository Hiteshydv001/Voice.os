import { createPublicKey, createVerify, KeyObject } from "crypto";
import { Request, Response, NextFunction } from "express";
import twilio from "twilio";

// ---------------------------------------------------------------------------
// Clerk session-token verification (no extra dependency).
// Session tokens are RS256 JWTs signed by your Clerk instance. We verify the
// signature against the instance JWKS, then check issuer, expiry and, when
// present, that the token was minted for one of our own origins (azp).
// https://clerk.com/docs/backend-requests/manual-jwt
// ---------------------------------------------------------------------------

const CLERK_ISSUER = (process.env.CLERK_ISSUER || "").replace(/\/$/, "");
const IS_PROD = process.env.NODE_ENV === "production";

let jwksCache: { keys: Map<string, KeyObject>; expires: number } | null = null;

async function getSigningKey(kid: string): Promise<KeyObject | undefined> {
  const fresh = !jwksCache || jwksCache.expires < Date.now();
  if (fresh || !jwksCache!.keys.has(kid)) {
    const res = await fetch(`${CLERK_ISSUER}/.well-known/jwks.json`);
    if (!res.ok) throw new Error(`Failed to fetch Clerk JWKS: ${res.status}`);
    const { keys } = (await res.json()) as { keys: any[] };
    const map = new Map<string, KeyObject>();
    for (const jwk of keys) {
      if (jwk.kid && jwk.kty === "RSA") map.set(jwk.kid, createPublicKey({ key: jwk, format: "jwk" }));
    }
    jwksCache = { keys: map, expires: Date.now() + 3600_000 };
  }
  return jwksCache!.keys.get(kid);
}

function b64urlJson(part: string): any {
  return JSON.parse(Buffer.from(part, "base64url").toString("utf8"));
}

/** Origins allowed to have minted a token (the token's `azp` claim). Set by the server. */
let isAllowedOrigin: (origin: string) => boolean = () => true;
export function setAllowedOriginCheck(fn: (origin: string) => boolean) {
  isAllowedOrigin = fn;
}

export interface AuthedUser {
  /** Clerk user id. Also the Firebase uid, via Clerk's Firebase integration. */
  uid: string;
}

export async function verifySessionToken(token: string): Promise<AuthedUser> {
  const parts = token.split(".");
  if (parts.length !== 3) throw new Error("Malformed token");
  const [h, p, sig] = parts;
  const header = b64urlJson(h);
  const payload = b64urlJson(p);

  if (header.alg !== "RS256") throw new Error("Unexpected token algorithm");
  const key = await getSigningKey(header.kid);
  if (!key) throw new Error("Unknown signing key");

  const verifier = createVerify("RSA-SHA256");
  verifier.update(`${h}.${p}`);
  if (!verifier.verify(key, Buffer.from(sig, "base64url"))) throw new Error("Bad signature");

  const now = Math.floor(Date.now() / 1000);
  const leeway = 10;
  if (payload.iss !== CLERK_ISSUER) throw new Error("Wrong issuer");
  if (typeof payload.exp !== "number" || payload.exp < now - leeway) throw new Error("Token expired");
  if (typeof payload.nbf === "number" && payload.nbf > now + leeway) throw new Error("Token not yet valid");
  if (!payload.sub) throw new Error("Missing subject");
  if (payload.azp && !isAllowedOrigin(String(payload.azp).replace(/\/$/, ""))) {
    throw new Error("Token issued for an unknown origin");
  }

  return { uid: payload.sub };
}

/** True when the server checks tokens. In development without CLERK_ISSUER, auth is skipped. */
export function authEnforced(): boolean {
  return !!CLERK_ISSUER || IS_PROD;
}

if (!CLERK_ISSUER) {
  if (IS_PROD) {
    console.error("❌ CLERK_ISSUER is not set: all /api requests will be rejected until it is.");
  } else {
    console.warn("⚠️  CLERK_ISSUER is not set: /api auth is DISABLED (development only).");
  }
}

export async function userFromBearer(header: string | undefined): Promise<AuthedUser | null> {
  const m = /^Bearer (.+)$/.exec(header || "");
  if (!m) return null;
  try {
    return await verifySessionToken(m[1]);
  } catch (err: any) {
    console.warn("Rejected session token:", err.message);
    return null;
  }
}

/** Express middleware: require a valid Clerk session token. Sets res.locals.user. */
export async function requireUser(req: Request, res: Response, next: NextFunction) {
  if (req.method === "OPTIONS") return next();
  if (!authEnforced()) return next();
  if (!CLERK_ISSUER) {
    res.status(503).json({ error: "Server authentication is not configured." });
    return;
  }
  const user = await userFromBearer(req.headers.authorization);
  if (!user) {
    res.status(401).json({ error: "Sign in required." });
    return;
  }
  res.locals.user = user;
  next();
}

// ---------------------------------------------------------------------------
// Twilio webhook signature validation.
// ---------------------------------------------------------------------------

const TWILIO_AUTH_TOKEN = process.env.TWILIO_AUTH_TOKEN || "";
const PUBLIC_URL = (process.env.PUBLIC_URL || "").replace(/\/$/, "");
const SKIP_TWILIO_SIGNATURE = process.env.TWILIO_SKIP_SIGNATURE_CHECK === "true";

/** Express middleware: only accept requests Twilio signed with our auth token. */
export function requireTwilioSignature(req: Request, res: Response, next: NextFunction) {
  if (SKIP_TWILIO_SIGNATURE || !TWILIO_AUTH_TOKEN) return next();
  const signature = req.header("X-Twilio-Signature") || "";
  const params = req.method === "POST" ? req.body || {} : {};
  // Twilio signs the exact URL it requested; PUBLIC_URL may or may not end with "/".
  const raw = process.env.PUBLIC_URL || "";
  const candidates = [`${PUBLIC_URL}${req.originalUrl}`, `${raw}${req.originalUrl}`];
  if (signature && candidates.some((url) => twilio.validateRequest(TWILIO_AUTH_TOKEN, signature, url, params))) {
    return next();
  }
  console.warn(`Rejected unsigned/invalid Twilio webhook: ${req.method} ${req.originalUrl}`);
  res.status(403).send("Invalid Twilio signature");
}
