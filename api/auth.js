import {
  clearSessionCookie,
  createSessionCookie,
  hashPasscode,
  isAuthenticated,
  readBody,
  readStore,
  sendJson,
  verifyPasscode,
  writeStore
} from "./_store.js";

export default async function handler(req, res) {
  try {
    if (req.method === "GET") {
      return sendJson(res, 200, { ok: isAuthenticated(req) });
    }
    if (req.method !== "POST") {
      return sendJson(res, 405, { error: "Method not allowed" });
    }

    const body = await readBody(req);
    const action = body.action || "login";

    if (action === "logout") {
      return sendJson(
        res,
        200,
        { ok: false },
        { "Set-Cookie": clearSessionCookie(req) }
      );
    }

    const store = await readStore();

    if (action === "login") {
      const check = verifyPasscode(body.passcode, store);
      if (!check.configured) {
        return sendJson(res, 503, {
          error: "Owner passcode is not configured on the server yet."
        });
      }
      if (!check.ok) {
        return sendJson(res, 401, { error: "Incorrect owner passcode." });
      }
      return sendJson(
        res,
        200,
        { ok: true },
        { "Set-Cookie": createSessionCookie(req) }
      );
    }

    if (action === "change_passcode") {
      if (!isAuthenticated(req)) {
        return sendJson(res, 401, { error: "Sign in required." });
      }
      const check = verifyPasscode(body.currentPasscode, store);
      if (!check.ok) {
        return sendJson(res, 401, { error: "Current passcode is incorrect." });
      }
      const next = String(body.newPasscode || "").trim();
      if (next.length < 6 || next.length > 64) {
        return sendJson(res, 400, {
          error: "New passcode must be between 6 and 64 characters."
        });
      }
      store.passHash = hashPasscode(next);
      await writeStore(store);
      return sendJson(res, 200, { ok: true });
    }

    return sendJson(res, 400, { error: "Unknown auth action." });
  } catch (err) {
    return sendJson(res, 500, { error: err?.message || "Server auth error." });
  }
}
