import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { get, put } from "@vercel/blob";

const BLOB_PATH = "arunodaya/store.json";
const COOKIE_NAME = "arunodaya_sess";
const DEFAULT_UPD = "2026-12-16";
const MAX_REVS = 30;
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function localStorePath() {
  return process.env.LOCAL_STORE_PATH || path.join(os.tmpdir(), "arunodaya-dev-store.json");
}

function defaultStore() {
  return { upd: DEFAULT_UPD, updAt: null, rev: 0, inv: [], revs: [], passHash: null };
}

export async function readStore() {
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    const res = await get(BLOB_PATH, { access: "private", useCache: false });
    if (!res || res.statusCode !== 200) return defaultStore();
    const txt = await new Response(res.stream).text();
    const parsed = JSON.parse(txt);
    return { ...defaultStore(), ...parsed };
  }
  if (process.env.VERCEL === "1") {
    throw new Error("BLOB_READ_WRITE_TOKEN is not configured on Vercel.");
  }
  const p = localStorePath();
  if (!fs.existsSync(p)) return defaultStore();
  return { ...defaultStore(), ...JSON.parse(fs.readFileSync(p, "utf8")) };
}

export async function writeStore(store) {
  const payload = JSON.stringify(store);
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    await put(BLOB_PATH, payload, {
      access: "private",
      allowOverwrite: true,
      addRandomSuffix: false,
      contentType: "application/json",
      cacheControlMaxAge: 60
    });
    return;
  }
  if (process.env.VERCEL === "1") {
    throw new Error("BLOB_READ_WRITE_TOKEN is not configured on Vercel.");
  }
  fs.writeFileSync(localStorePath(), payload, "utf8");
}

function sessionKey() {
  const raw =
    process.env.SESSION_SECRET ||
    process.env.ADMIN_PASSCODE ||
    process.env.BLOB_READ_WRITE_TOKEN ||
    "arunodaya-local-dev-key";
  return crypto.createHash("sha256").update(raw).digest();
}

export function hashPasscode(pass) {
  const salt = crypto.randomBytes(16).toString("hex");
  const dk = crypto.scryptSync(String(pass), salt, 64).toString("hex");
  return `${salt}:${dk}`;
}

export function verifyPasscode(input, store) {
  const s = String(input || "");
  if (!s) return { ok: false, configured: true };
  if (store.passHash && store.passHash.includes(":")) {
    const [salt, hex] = store.passHash.split(":");
    const dk = crypto.scryptSync(s, salt, 64);
    const target = Buffer.from(hex, "hex");
    if (dk.length !== target.length) return { ok: false, configured: true };
    return { ok: crypto.timingSafeEqual(dk, target), configured: true };
  }
  const envPass = process.env.ADMIN_PASSCODE;
  if (!envPass) return { ok: false, configured: false };
  const a = crypto.createHash("sha256").update(s).digest();
  const b = crypto.createHash("sha256").update(String(envPass)).digest();
  return { ok: crypto.timingSafeEqual(a, b), configured: true };
}

export function createSessionCookie(req) {
  const data = Buffer.from(
    JSON.stringify({ iat: Date.now(), exp: Date.now() + SESSION_TTL_MS, v: 1 })
  ).toString("base64url");
  const sig = crypto.createHmac("sha256", sessionKey()).update(data).digest("base64url");
  const secure =
    req.headers["x-forwarded-proto"] === "https" || process.env.VERCEL === "1";
  return `${COOKIE_NAME}=${data}.${sig}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(
    SESSION_TTL_MS / 1000
  )}${secure ? "; Secure" : ""}`;
}

export function clearSessionCookie(req) {
  const secure =
    req.headers["x-forwarded-proto"] === "https" || process.env.VERCEL === "1";
  return `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${
    secure ? "; Secure" : ""
  }`;
}

export function isAuthenticated(req) {
  const raw = req.headers.cookie || "";
  const match = raw
    .split(";")
    .map(c => c.trim())
    .find(c => c.startsWith(`${COOKIE_NAME}=`));
  if (!match) return false;
  const token = match.slice(COOKIE_NAME.length + 1);
  const dot = token.indexOf(".");
  if (dot < 1) return false;
  const data = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  const expected = crypto
    .createHmac("sha256", sessionKey())
    .update(data)
    .digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;
  try {
    const payload = JSON.parse(Buffer.from(data, "base64url").toString("utf8"));
    return typeof payload.exp === "number" && payload.exp > Date.now();
  } catch {
    return false;
  }
}

export function sanitizeInv(arr) {
  if (!Array.isArray(arr)) return [];
  const used = new Set();
  let nextId = 1;
  return arr.slice(0, 5000).reduce((acc, item) => {
    if (!item || typeof item !== "object") return acc;
    const n = String(item.n || "").trim().slice(0, 140);
    if (!n) return acc;
    let id = Math.floor(Number(item.id) || 0);
    if (id < 1 || used.has(id)) {
      while (used.has(nextId)) nextId++;
      id = nextId;
    }
    used.add(id);
    const g = String(item.g || "").trim().slice(0, 180);
    const c = String(item.c || "General").trim().slice(0, 60) || "General";
    const p = Math.round(Math.max(0, Number(item.p) || 0) * 100) / 100;
    const pr = Math.round(Math.max(0, Number(item.pr ?? item.purchaseRate) || 0) * 100) / 100;
    const s = Math.max(0, Math.floor(Number(item.s) || 0));
    const r = item.r ? 1 : 0;
    acc.push({ id, n, g, c, p, pr, s, r });
    return acc;
  }, []);
}

export function computeStats(inv) {
  let inStock = 0;
  let lowStock = 0;
  let outOfStock = 0;
  let rxCount = 0;
  for (const item of inv) {
    if (item.s <= 0) outOfStock++;
    else if (item.s <= 10) lowStock++;
    else inStock++;
    if (item.r) rxCount++;
  }
  return { inStock, lowStock, outOfStock, rxCount };
}

export function makeRevision(revNum, inv, upd, note) {
  return {
    id: crypto.randomUUID(),
    rev: revNum,
    at: new Date().toISOString(),
    upd,
    note: String(note || "Inventory updated").trim().slice(0, 140) || "Inventory updated",
    count: inv.length,
    stats: computeStats(inv),
    inv
  };
}

export function trimRevisions(revs) {
  return revs.slice(0, MAX_REVS);
}

export async function readBody(req) {
  if (req.body && typeof req.body === "object") return req.body;
  if (typeof req.body === "string") return req.body ? JSON.parse(req.body) : {};
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const txt = Buffer.concat(chunks).toString("utf8").trim();
  return txt ? JSON.parse(txt) : {};
}

export function sendJson(res, status, data, extraHeaders = {}) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store, max-age=0");
  for (const [k, v] of Object.entries(extraHeaders)) res.setHeader(k, v);
  res.end(JSON.stringify(data));
}
