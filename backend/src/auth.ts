import { createVerify } from "crypto";
import { Request, Response, NextFunction } from "express";
import twilio from "twilio";

// ---------------------------------------------------------------------------
// Firebase ID token verification (no firebase-admin dependency).
// Tokens are RS256 JWTs signed by Google; we check the signature against
// Google's published certificates and validate audience, issuer and expiry.
// https://firebase.google.com/docs/auth/admin/verify-id-tokens#verify_id_tokens_using_a_third-party_jwt_library
// ---------------------------------------------------------------------------

const CERTS_URL =
  "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com";

const PROJECT_ID = process.env.FIREBASE_PROJECT_ID || "";
const IS_PROD = process.env.NODE_ENV === "production";

let certCache: { certs: Record<string, string>; expires: number } | null = null;

async function getCerts(): Promise<Record<string, string>> {
  if (certCache && certCache.expires > Date.now()) return certCache.certs;
  const res = await fetch(CERTS_URL);
  if (!res.ok) throw new Error(`Failed to fetch Google certs: ${res.status}`);
  const maxAge = /max-age=(\d+)/.exec(res.headers.get("cache-control") || "");
  const certs = (await res.json()) as Record<string, string>;
  certCache = { certs, expires: Date.now() + (maxAge ? parseInt(maxAge[1], 10) * 1000 : 3600_000) };
  return certs;
}

function b64urlJson(part: string): any {
  return JSON.parse(Buffer.from(part, "base64url").toString("utf8"));
}

export interface AuthedUser {
  uid: string;
  email?: string;
}

export async function verifyIdToken(token: string): Promise<AuthedUser> {
  const parts = token.split(".");
  if (parts.length !== 3) throw new Error("Malformed token");
  const [h, p, sig] = parts;
  const header = b64urlJson(h);
  const payload = b64urlJson(p);

  if (header.alg !== "RS256") throw new Error("Unexpected token algorithm");
  const certs = await getCerts();
  const cert = certs[header.kid];
  if (!cert) throw new Error("Unknown signing key");

  const verifier = createVerify("RSA-SHA256");
  verifier.update(`${h}.${p}`);
  if (!verifier.verify(cert, Buffer.from(sig, "base64url"))) throw new Error("Bad signature");

  const now = Math.floor(Date.now() / 1000);
  if (payload.aud !== PROJECT_ID) throw new Error("Wrong audience");
  if (payload.iss !== `https://securetoken.google.com/${PROJECT_ID}`) throw new Error("Wrong issuer");
  if (typeof payload.exp !== "number" || payload.exp < now - 30) throw new Error("Token expired");
  if (typeof payload.iat !== "number" || payload.iat > now + 300) throw new Error("Token issued in the future");
  if (!payload.sub) throw new Error("Missing subject");

  return { uid: payload.sub, email: payload.email };
}

/** True when the server can verify tokens. In development without a project id, auth is skipped. */
export function authEnforced(): boolean {
  return !!PROJECT_ID || IS_PROD;
}

if (!PROJECT_ID) {
  if (IS_PROD) {
    console.error("❌ FIREBASE_PROJECT_ID is not set: all /api requests will be rejected until it is.");
  } else {
    console.warn("⚠️  FIREBASE_PROJECT_ID is not set: /api auth is DISABLED (development only).");
  }
}

export async function userFromBearer(header: string | undefined): Promise<AuthedUser | null> {
  const m = /^Bearer (.+)$/.exec(header || "");
  if (!m) return null;
  try {
    return await verifyIdToken(m[1]);
  } catch (err: any) {
    console.warn("Rejected ID token:", err.message);
    return null;
  }
}

/** Express middleware: require a valid Firebase ID token. Sets res.locals.user. */
export async function requireUser(req: Request, res: Response, next: NextFunction) {
  if (req.method === "OPTIONS") return next();
  if (!authEnforced()) return next();
  if (!PROJECT_ID) {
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
