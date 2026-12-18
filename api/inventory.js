import {
  isAuthenticated,
  makeRevision,
  readBody,
  readStore,
  sanitizeInv,
  sendJson,
  trimRevisions,
  writeStore
} from "./_store.js";

function istToday() {
  const d = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
}

export default async function handler(req, res) {
  try {
    const store = await readStore();
    const authed = isAuthenticated(req);

    if (req.method === "GET") {
      if (authed) {
        return sendJson(res, 200, {
          upd: store.upd,
          updAt: store.updAt || store.upd,
          rev: store.rev,
          inv: store.inv,
          revs: store.revs
        });
      }
      return sendJson(res, 200, {
        upd: store.upd,
        updAt: store.updAt || store.upd,
        rev: store.rev,
        inv: store.inv
      });
    }

    if (req.method !== "POST") {
      return sendJson(res, 405, { error: "Method not allowed" });
    }
    if (!authed) {
      return sendJson(res, 401, {
        error: "Session expired. Please unlock the owner console again."
      });
    }

    const body = await readBody(req);
    const action = body.action || "publish";

    if (action === "publish") {
      if (
        typeof body.baseRev === "number" &&
        body.baseRev !== store.rev &&
        !body.force
      ) {
        return sendJson(res, 409, {
          error: "Another session published a newer revision. Reloading latest stock.",
          upd: store.upd,
          rev: store.rev,
          inv: store.inv,
          revs: store.revs
        });
      }
      const cleanInv = sanitizeInv(body.inv);
      const today = istToday();
      const nowIso = new Date().toISOString();
      const nextRev = (Number(store.rev) || 0) + 1;
      const revEntry = makeRevision(nextRev, cleanInv, today, body.note);
      store.inv = cleanInv;
      store.upd = today;
      store.updAt = nowIso;
      store.rev = nextRev;
      store.revs = trimRevisions([revEntry, ...(store.revs || [])]);
      await writeStore(store);
      return sendJson(res, 200, {
        ok: true,
        upd: store.upd,
        updAt: store.updAt,
        rev: store.rev,
        inv: store.inv,
        revs: store.revs
      });
    }

    if (action === "restore") {
      const target = (store.revs || []).find(r => r.id === body.revId);
      if (!target) {
        return sendJson(res, 404, { error: "Revision not found." });
      }
      const cleanInv = sanitizeInv(target.inv);
      const today = istToday();
      const nowIso = new Date().toISOString();
      const nextRev = (Number(store.rev) || 0) + 1;
      const revEntry = makeRevision(
        nextRev,
        cleanInv,
        today,
        `Restored from Rev #${target.rev}`
      );
      store.inv = cleanInv;
      store.upd = today;
      store.updAt = nowIso;
      store.rev = nextRev;
      store.revs = trimRevisions([revEntry, ...(store.revs || [])]);
      await writeStore(store);
      return sendJson(res, 200, {
        ok: true,
        upd: store.upd,
        updAt: store.updAt,
        rev: store.rev,
        inv: store.inv,
        revs: store.revs
      });
    }

    return sendJson(res, 400, { error: "Unknown inventory action." });
  } catch (err) {
    return sendJson(res, 500, { error: err?.message || "Server inventory error." });
  }
}
