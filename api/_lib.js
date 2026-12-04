import crypto from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const COOKIE = "timmy";
const MAX_AGE = 60 * 60 * 24 * 180; // 180 days

function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 16) throw new Error("SESSION_SECRET is not set (use 32+ random characters)");
  return s;
}
const sign = (v) => crypto.createHmac("sha256", secret()).update(v).digest("base64url");

export function makeSession() {
  const exp = String(Math.floor(Date.now() / 1000) + MAX_AGE);
  return exp + "." + sign(exp);
}
export function setSessionCookie(res, value, maxAge = MAX_AGE) {
  res.setHeader("Set-Cookie", `${COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`);
}
function readCookie(req) {
  const raw = req.headers.cookie || "";
  for (const part of raw.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === COOKIE) return v.join("=");
  }
  return null;
}
export function isAuthed(req) {
  const c = readCookie(req);
  if (!c) return false;
  const [exp, sig] = c.split(".");
  if (!exp || !sig || Number(exp) < Date.now() / 1000) return false;
  const good = sign(exp);
  return sig.length === good.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(good));
}
export function passwordOk(given) {
  const want = process.env.APP_PASSWORD || "";
  if (!want || typeof given !== "string") return false;
  const a = crypto.createHash("sha256").update(given).digest();
  const b = crypto.createHash("sha256").update(want).digest();
  return crypto.timingSafeEqual(a, b);
}

/** Wraps a handler: requires login, sets JSON + no-store, turns throws into 500s. */
export function guarded(handler) {
  return async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    try {
      if (!isAuthed(req)) return res.status(401).json({ error: "login" });
      return await handler(req, res);
    } catch (e) {
      console.error(e);
      const msg = e && (e.message || e.error || e.msg) ? String(e.message || e.error || e.msg) : "server error";
      return res.status(500).json({ error: msg });
    }
  };
}

let sb;
export function supabase() {
  if (!sb) {
    const raw = (process.env.SUPABASE_URL || "").trim(), key = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
    if (!raw || !key) throw new Error("SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are not set");
    // Accept a pasted URL with extra parts like /rest/v1/ or a trailing slash: keep only https://xxxx.supabase.co
    let url;
    try { url = new URL(raw.startsWith("http") ? raw : "https://" + raw).origin; } catch { throw new Error("SUPABASE_URL is not a valid URL"); }
    sb = createClient(url, key, { auth: { persistSession: false } });
  }
  return sb;
}
export const BUCKET = "files";
