// Nomination library: trainers, saved nominations, public search, images.
// Storage: Cloudflare D1 (binding DB). No logins: each phone holds a random key;
// the server only stores a hash of it.
//
// Public visibility rule: a nomination appears in the library ONLY after its owner
// marks it Accepted or Rejected. Pending nominations are never listed, so the
// library can't be used to find nominations that are still in voting.

const LIMITS = { name: 15, title: 80, description: 300, supportingInfo: 600, reason: 300, guess: 120 };
const MAX_IMG_BYTES = 600_000;   // full photo (site sends ~100-250 KB)
const MAX_THUMB_BYTES = 80_000;  // list thumbnail (~15-40 KB)
const MAX_SAVES_PER_DAY = 20;    // per phone
const PAGE_SIZE = 20;
const MAX_SAVES_PER_IP = 40;     // per internet connection per day (stops "clear browser, save again" spam)
const REPORTS_TO_HIDE = 3;       // reports from different phones before a public nomination is hidden for admin review
const ADMIN_TRIES = 5;           // wrong admin keys per connection per hour before a 1-hour lockout

let schemaReady = false;
async function ensureSchema(db) {
  if (schemaReady) return;
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS trainers (
      code TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE COLLATE NOCASE,
      key_hash TEXT NOT NULL,
      recovery_hash TEXT NOT NULL,
      created INTEGER NOT NULL)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS nominations (
      id TEXT PRIMARY KEY,
      owner_hash TEXT NOT NULL,
      trainer_code TEXT,
      title TEXT NOT NULL,
      description TEXT,
      supporting TEXT,
      object_guess TEXT,
      rating TEXT,
      checks TEXT,
      issues TEXT,
      lang TEXT,
      status TEXT NOT NULL DEFAULT 'pending',
      reason TEXT,
      created INTEGER NOT NULL,
      decided INTEGER,
      img BLOB,
      thumb BLOB)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS nom_owner ON nominations(owner_hash, created)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS nom_public ON nominations(status, decided)`),
    // One report per phone per nomination
    db.prepare(`CREATE TABLE IF NOT EXISTS reports (
      nom_id TEXT NOT NULL,
      reporter_hash TEXT NOT NULL,
      created INTEGER NOT NULL,
      PRIMARY KEY (nom_id, reporter_hash))`),
    // Nominations an admin looked at and kept: reports no longer hide them
    db.prepare(`CREATE TABLE IF NOT EXISTS reviewed (nom_id TEXT PRIMARY KEY, created INTEGER NOT NULL)`),
  ]);
  schemaReady = true;
}

async function sha256(s) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(s)));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
const validKey = (k) => typeof k === "string" && /^[A-Za-z0-9_-]{24,128}$/.test(k);
const clip = (s, n) => String(s ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").trim().slice(0, n);
const cleanCode = (c) => String(c ?? "").replace(/\D/g, "");
const b64ToBytes = (b64) => {
  const bin = atob(String(b64 || ""));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
};
const isJpeg = (u8) => u8.length > 3 && u8[0] === 0xff && u8[1] === 0xd8 && u8[2] === 0xff;
const randomToken = (bytes = 12) => {
  const a = crypto.getRandomValues(new Uint8Array(bytes));
  return [...a].map((b) => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[b % 32]).join("");
};
// Hidden = enough reports and no admin has kept it yet
const NOT_HIDDEN = `NOT (n.id NOT IN (SELECT nom_id FROM reviewed) AND (SELECT COUNT(*) FROM reports r WHERE r.nom_id = n.id) >= ${REPORTS_TO_HIDE})`;
const ipOf = (request) => request.headers.get("CF-Connecting-IP") || "unknown";
const today = () => new Date().toISOString().slice(0, 10);
function adminOk(request, env) {
  const given = request.headers.get("X-Admin-Key") || "";
  return !!env.ADMIN_KEY && given.length >= 12 && given === env.ADMIN_KEY;
}

export async function handleLibrary(request, env, url, json, originOk) {
  if (!env.DB) return json({ error: "library_not_configured" }, 503);
  const db = env.DB;
  await ensureSchema(db);
  const path = url.pathname;

  // ---------- Images (public GET) ----------
  let m = path.match(/^\/img\/([a-f0-9-]{36})\/(thumb|full)$/);
  if (m && request.method === "GET") {
    const col = m[2] === "thumb" ? "thumb" : "img";
    const row = await db.prepare(`SELECT ${col} AS b FROM nominations WHERE id = ?`).bind(m[1]).first();
    if (!row || !row.b) return new Response("Not found", { status: 404 });
    return new Response(new Uint8Array(row.b), {
      headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=86400, immutable", "X-Content-Type-Options": "nosniff" },
    });
  }

  // ---------- Public library (GET) ----------
  if (path === "/api/library" && request.method === "GET") {
    const q = clip(url.searchParams.get("q"), 60);
    const status = url.searchParams.get("status");
    const page = Math.max(0, parseInt(url.searchParams.get("page") || "0", 10) || 0);
    const where = ["n.status IN ('accepted','rejected')", NOT_HIDDEN];
    const args = [];
    if (status === "accepted" || status === "rejected") { where.push("n.status = ?"); args.push(status); }
    if (q) {
      const like = `%${q.replace(/[%_\\]/g, (c) => "\\" + c)}%`;
      where.push(`(n.title LIKE ? ESCAPE '\\' OR n.description LIKE ? ESCAPE '\\' OR n.supporting LIKE ? ESCAPE '\\' OR n.reason LIKE ? ESCAPE '\\' OR t.name LIKE ? ESCAPE '\\')`);
      args.push(like, like, like, like, like);
    }
    const sql = `SELECT n.id, n.title, n.description, n.rating, n.status, n.reason, n.decided, t.name AS trainer
      FROM nominations n LEFT JOIN trainers t ON t.code = n.trainer_code
      WHERE ${where.join(" AND ")} ORDER BY n.decided DESC LIMIT ? OFFSET ?`;
    const { results } = await db.prepare(sql).bind(...args, PAGE_SIZE + 1, page * PAGE_SIZE).all();
    return json({ items: results.slice(0, PAGE_SIZE), more: results.length > PAGE_SIZE });
  }

  m = path.match(/^\/api\/nominations\/([a-f0-9-]{36})$/);
  if (m && request.method === "GET") {
    const row = await db.prepare(`SELECT n.id, n.title, n.description, n.supporting, n.object_guess, n.rating, n.checks, n.issues,
        n.status, n.reason, n.created, n.decided, t.name AS trainer
      FROM nominations n LEFT JOIN trainers t ON t.code = n.trainer_code
      WHERE n.id = ? AND n.status IN ('accepted','rejected')${adminOk(request, env) ? "" : " AND " + NOT_HIDDEN}`).bind(m[1]).first();
    if (!row) return json({ error: "not_found" }, 404);
    return json(parseRow(row));
  }

  // ---------- Everything below changes data: same-site POST only ----------
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  if (!originOk) return json({ error: "origin_not_allowed" }, 403);
  let body;
  try { body = await request.json(); } catch { return json({ error: "bad_json" }, 400); }
  // Admin key guessing: after ADMIN_TRIES wrong keys from one connection, refuse admin for an hour
  const givenAdmin = request.headers.get("X-Admin-Key") || "";
  let isAdmin = false;
  if (givenAdmin) {
    const tryKey = `adm:${ipOf(request)}`;
    const tries = env.RATE_KV ? parseInt((await env.RATE_KV.get(tryKey)) || "0", 10) : 0;
    if (tries >= ADMIN_TRIES) {
      if (path.startsWith("/api/admin/")) return json({ error: "too_many_tries" }, 429);
    } else {
      isAdmin = adminOk(request, env);
      if (!isAdmin && env.RATE_KV) await env.RATE_KV.put(tryKey, String(tries + 1), { expirationTtl: 3600 });
    }
  }

  // Admin check (used by the page to unlock admin delete buttons)
  if (path === "/api/admin/check") return json({ ok: isAdmin }, isAdmin ? 200 : 403);

  // Admin delete (no owner key needed)
  m = path.match(/^\/api\/admin\/delete\/([a-f0-9-]{36})$/);
  if (m) {
    if (!isAdmin) return json({ error: "not_admin" }, 403);
    await db.batch([
      db.prepare("DELETE FROM nominations WHERE id = ?").bind(m[1]),
      db.prepare("DELETE FROM reports WHERE nom_id = ?").bind(m[1]),
      db.prepare("DELETE FROM reviewed WHERE nom_id = ?").bind(m[1]),
    ]);
    return json({ ok: true });
  }

  // Admin review list: public nominations, reported ones first, then newest
  if (path === "/api/admin/recent") {
    if (!isAdmin) return json({ error: "not_admin" }, 403);
    const { results } = await db.prepare(`SELECT n.id, n.title, n.status, n.decided, t.name AS trainer,
        (SELECT COUNT(*) FROM reports r WHERE r.nom_id = n.id) AS reports,
        n.id IN (SELECT nom_id FROM reviewed) AS kept
      FROM nominations n LEFT JOIN trainers t ON t.code = n.trainer_code
      WHERE n.status IN ('accepted','rejected')
      ORDER BY (CASE WHEN n.id NOT IN (SELECT nom_id FROM reviewed) AND (SELECT COUNT(*) FROM reports r WHERE r.nom_id = n.id) > 0 THEN 0 ELSE 1 END), n.decided DESC
      LIMIT 40`).all();
    return json({ items: results.map((r) => ({ ...r, hidden: !r.kept && r.reports >= REPORTS_TO_HIDE })) });
  }

  // Admin keeps a reported nomination: clears its reports and stops new ones hiding it
  m = path.match(/^\/api\/admin\/keep\/([a-f0-9-]{36})$/);
  if (m) {
    if (!isAdmin) return json({ error: "not_admin" }, 403);
    await db.batch([
      db.prepare("DELETE FROM reports WHERE nom_id = ?").bind(m[1]),
      db.prepare("INSERT OR IGNORE INTO reviewed (nom_id, created) VALUES (?, ?)").bind(m[1], Date.now()),
    ]);
    return json({ ok: true });
  }

  // Admin reset: new recovery code for a trainer who lost theirs (admin verifies them in person first)
  if (path === "/api/admin/reset") {
    if (!isAdmin) return json({ error: "not_admin" }, 403);
    const name = clip(body.name, LIMITS.name);
    const t = await db.prepare("SELECT code, name FROM trainers WHERE name = ? COLLATE NOCASE").bind(name).first();
    if (!t) return json({ error: "trainer_not_found" }, 404);
    const recovery = randomToken(10);
    await db.prepare("UPDATE trainers SET recovery_hash = ? WHERE code = ?").bind(await sha256("r:" + t.code + ":" + recovery), t.code).run();
    return json({ ok: true, name: t.name, codeEnd: t.code.slice(-4), recovery });
  }

  if (!validKey(body.key)) return json({ error: "bad_key" }, 400);
  const keyHash = await sha256("k:" + body.key);

  // Report a public nomination (one report per phone; owners can't report their own)
  m = path.match(/^\/api\/report\/([a-f0-9-]{36})$/);
  if (m) {
    const row = await db.prepare("SELECT owner_hash, status FROM nominations WHERE id = ?").bind(m[1]).first();
    if (!row || !["accepted", "rejected"].includes(row.status)) return json({ error: "not_found" }, 404);
    if (row.owner_hash === keyHash) return json({ error: "own_nomination" }, 400);
    await db.prepare("INSERT OR IGNORE INTO reports (nom_id, reporter_hash, created) VALUES (?, ?, ?)").bind(m[1], keyHash, Date.now()).run();
    return json({ ok: true });
  }

  // Who am I (trainer profile tied to this phone key)
  if (path === "/api/me") {
    const t = await db.prepare("SELECT name, code FROM trainers WHERE key_hash = ?").bind(keyHash).first();
    return json({ trainer: t ? { name: t.name, code: t.code, codeEnd: t.code.slice(-4) } : null });
  }

  // Register a trainer name + trainer code
  if (path === "/api/trainer") {
    const name = clip(body.name, LIMITS.name);
    const code = cleanCode(body.code);
    if (!/^[A-Za-z0-9_]{2,15}$/.test(name)) return json({ error: "bad_name" }, 400);
    if (!/^\d{12}$/.test(code)) return json({ error: "bad_code" }, 400);
    const already = await db.prepare("SELECT code FROM trainers WHERE key_hash = ?").bind(keyHash).first();
    if (already) return json({ error: "already_registered" }, 409);
    const byCode = await db.prepare("SELECT 1 FROM trainers WHERE code = ?").bind(code).first();
    if (byCode) return json({ error: "code_taken" }, 409);
    const byName = await db.prepare("SELECT 1 FROM trainers WHERE name = ? COLLATE NOCASE").bind(name).first();
    if (byName) return json({ error: "name_taken" }, 409);
    const recovery = randomToken(10);
    try {
      await db.prepare("INSERT INTO trainers (code, name, key_hash, recovery_hash, created) VALUES (?, ?, ?, ?, ?)")
        .bind(code, name, keyHash, await sha256("r:" + code + ":" + recovery), Date.now()).run();
    } catch {
      return json({ error: "name_taken" }, 409);
    }
    // Earlier anonymous saves from this phone become this trainer's
    await db.prepare("UPDATE nominations SET trainer_code = ? WHERE owner_hash = ? AND trainer_code IS NULL").bind(code, keyHash).run();
    return json({ ok: true, name, codeEnd: code.slice(-4), recovery });
  }

  // Change trainer name and/or trainer code (new code = new recovery code)
  if (path === "/api/trainer/update") {
    const t = await db.prepare("SELECT code, name FROM trainers WHERE key_hash = ?").bind(keyHash).first();
    if (!t) return json({ error: "not_registered" }, 404);
    const name = body.name == null || body.name === "" ? t.name : clip(body.name, LIMITS.name);
    const code = body.code == null || cleanCode(body.code) === "" ? t.code : cleanCode(body.code);
    if (!/^[A-Za-z0-9_]{2,15}$/.test(name)) return json({ error: "bad_name" }, 400);
    if (!/^\d{12}$/.test(code)) return json({ error: "bad_code" }, 400);
    if (name.toLowerCase() !== t.name.toLowerCase()) {
      const byName = await db.prepare("SELECT 1 FROM trainers WHERE name = ? COLLATE NOCASE AND code != ?").bind(name, t.code).first();
      if (byName) return json({ error: "name_taken" }, 409);
    }
    let recovery = null;
    if (code !== t.code) {
      const byCode = await db.prepare("SELECT 1 FROM trainers WHERE code = ?").bind(code).first();
      if (byCode) return json({ error: "code_taken" }, 409);
      recovery = randomToken(10);
      await db.batch([
        db.prepare("UPDATE trainers SET code = ?, name = ?, recovery_hash = ? WHERE code = ?").bind(code, name, await sha256("r:" + code + ":" + recovery), t.code),
        db.prepare("UPDATE nominations SET trainer_code = ? WHERE trainer_code = ?").bind(code, t.code),
      ]);
    } else {
      try { await db.prepare("UPDATE trainers SET name = ? WHERE code = ?").bind(name, t.code).run(); }
      catch { return json({ error: "name_taken" }, 409); }
    }
    return json({ ok: true, name, code, codeEnd: code.slice(-4), recovery });
  }

  // Make a new recovery code (the old one stops working)
  if (path === "/api/trainer/recovery") {
    const t = await db.prepare("SELECT code FROM trainers WHERE key_hash = ?").bind(keyHash).first();
    if (!t) return json({ error: "not_registered" }, 404);
    const recovery = randomToken(10);
    await db.prepare("UPDATE trainers SET recovery_hash = ? WHERE code = ?").bind(await sha256("r:" + t.code + ":" + recovery), t.code).run();
    return json({ ok: true, recovery });
  }

  // Remove the trainer name: shared nominations stay, shown as anonymous
  if (path === "/api/trainer/remove") {
    const t = await db.prepare("SELECT code FROM trainers WHERE key_hash = ?").bind(keyHash).first();
    if (!t) return json({ ok: true });
    await db.batch([
      db.prepare("UPDATE nominations SET trainer_code = NULL WHERE trainer_code = ?").bind(t.code),
      db.prepare("DELETE FROM trainers WHERE code = ?").bind(t.code),
    ]);
    return json({ ok: true });
  }

  // Move a trainer profile to this phone with the recovery code
  if (path === "/api/trainer/recover") {
    const code = cleanCode(body.code);
    const recovery = String(body.recovery || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    const t = await db.prepare("SELECT key_hash, recovery_hash, name FROM trainers WHERE code = ?").bind(code).first();
    if (!t || t.recovery_hash !== (await sha256("r:" + code + ":" + recovery))) return json({ error: "recovery_failed" }, 403);
    const mine = await db.prepare("SELECT code FROM trainers WHERE key_hash = ?").bind(keyHash).first();
    if (mine && mine.code !== code) return json({ error: "already_registered" }, 409);
    await db.batch([
      db.prepare("UPDATE nominations SET owner_hash = ? WHERE owner_hash = ?").bind(keyHash, t.key_hash),
      db.prepare("UPDATE trainers SET key_hash = ? WHERE code = ?").bind(keyHash, code),
    ]);
    return json({ ok: true, name: t.name, codeEnd: code.slice(-4) });
  }

  // Save a checked nomination (private until decided)
  if (path === "/api/nominations") {
    const since = Date.now() - 86_400_000;
    const count = await db.prepare("SELECT COUNT(*) AS c FROM nominations WHERE owner_hash = ? AND created > ?").bind(keyHash, since).first();
    if ((count?.c || 0) >= MAX_SAVES_PER_DAY) return json({ error: "save_limit" }, 429);
    const ipKey = `sv:${today()}:${ipOf(request)}`;
    const ipSaves = env.RATE_KV ? parseInt((await env.RATE_KV.get(ipKey)) || "0", 10) : 0;
    if (ipSaves >= MAX_SAVES_PER_IP) return json({ error: "save_limit_ip" }, 429);
    const d = body.nomination || {};
    const title = clip(d.title, LIMITS.title);
    if (!title) return json({ error: "missing_title" }, 400);
    let img, thumb;
    try { img = b64ToBytes(body.image); thumb = b64ToBytes(body.thumb); } catch { return json({ error: "bad_image" }, 400); }
    if (!isJpeg(img) || img.length > MAX_IMG_BYTES || !isJpeg(thumb) || thumb.length > MAX_THUMB_BYTES) return json({ error: "bad_image" }, 400);
    const t = await db.prepare("SELECT code FROM trainers WHERE key_hash = ?").bind(keyHash).first();
    const asTrainer = body.anonymous ? null : t ? t.code : null;
    const checks = Array.isArray(d.checks) ? d.checks.slice(0, 8).map((c) => ({ item: clip(c.item, 80), status: ["pass", "warn", "fail"].includes(c.status) ? c.status : "warn", note: clip(c.note, 200) })) : [];
    const issues = Array.isArray(d.issues) ? d.issues.slice(0, 8).map((x) => clip(x, 200)) : [];
    const id = crypto.randomUUID();
    await db.prepare(`INSERT INTO nominations (id, owner_hash, trainer_code, title, description, supporting, object_guess, rating, checks, issues, lang, status, created, img, thumb)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?)`)
      .bind(id, keyHash, asTrainer, title, clip(d.description, LIMITS.description), clip(d.supportingInfo, LIMITS.supportingInfo),
        clip(d.objectGuess, LIMITS.guess), ["strong", "possible", "unlikely"].includes(d.rating) ? d.rating : null,
        JSON.stringify(checks), JSON.stringify(issues), clip(d.lang, 5), Date.now(), img, thumb).run();
    if (env.RATE_KV) await env.RATE_KV.put(ipKey, String(ipSaves + 1), { expirationTtl: 172800 });
    return json({ ok: true, id });
  }

  // One of my nominations, any status (owner only)
  let mm = path.match(/^\/api\/mine\/([a-f0-9-]{36})$/);
  if (mm) {
    const row = await db.prepare(`SELECT n.id, n.title, n.description, n.supporting, n.object_guess, n.rating, n.checks, n.issues,
        n.status, n.reason, n.created, n.decided, n.trainer_code IS NULL AS anonymous, t.name AS trainer
      FROM nominations n LEFT JOIN trainers t ON t.code = n.trainer_code
      WHERE n.id = ? AND n.owner_hash = ?`).bind(mm[1], keyHash).first();
    if (!row) return json({ error: "not_found" }, 404);
    return json(parseRow(row));
  }

  // My nominations (all statuses)
  if (path === "/api/mine") {
    const { results } = await db.prepare(`SELECT id, title, rating, status, reason, created, decided, trainer_code IS NULL AS anonymous
      FROM nominations WHERE owner_hash = ? ORDER BY created DESC LIMIT 100`).bind(keyHash).all();
    return json({ items: results });
  }

  // Mark decided / undo, or delete own
  m = path.match(/^\/api\/nominations\/([a-f0-9-]{36})\/(status|delete)$/);
  if (m) {
    const row = await db.prepare("SELECT owner_hash FROM nominations WHERE id = ?").bind(m[1]).first();
    if (!row) return json({ error: "not_found" }, 404);
    if (row.owner_hash !== keyHash) return json({ error: "not_owner" }, 403);
    if (m[2] === "delete") {
      await db.batch([
        db.prepare("DELETE FROM nominations WHERE id = ?").bind(m[1]),
        db.prepare("DELETE FROM reports WHERE nom_id = ?").bind(m[1]),
        db.prepare("DELETE FROM reviewed WHERE nom_id = ?").bind(m[1]),
      ]);
      return json({ ok: true });
    }
    const status = body.status;
    if (!["pending", "accepted", "rejected"].includes(status)) return json({ error: "bad_status" }, 400);
    await db.prepare("UPDATE nominations SET status = ?, reason = ?, decided = ? WHERE id = ?")
      .bind(status, status === "rejected" ? clip(body.reason, LIMITS.reason) : null, status === "pending" ? null : Date.now(), m[1]).run();
    return json({ ok: true });
  }

  return json({ error: "not_found" }, 404);
}

function parseRow(r) {
  const out = { ...r };
  for (const k of ["checks", "issues"]) { try { out[k] = JSON.parse(r[k] || "[]"); } catch { out[k] = []; } }
  return out;
}
