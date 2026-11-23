import { DurableObject } from "cloudflare:workers";

type CodeRow = { codeHash: string; expiresAt: number; sentAt: number; tries: number };
type PasskeyRow = { id: string; accountId: string; publicKey: ArrayBuffer; counter: number; transports: string[] };
type ChallengeRow = { challenge: string; kind: "register" | "login"; accountId: string | null; expiresAt: number };

/** Private, serialised account state. Email addresses are stored only as authenticated ciphertext. */
export class Accounts extends DurableObject {
  private schemaReady = false;

  private schema() {
    if (this.schemaReady) return;
    const sql = this.ctx.storage.sql;
    sql.exec("CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, email_hash TEXT UNIQUE NOT NULL, email_box TEXT NOT NULL, created_at TEXT NOT NULL, last_seen TEXT NOT NULL)");
    sql.exec("CREATE TABLE IF NOT EXISTS email_codes (email_hash TEXT PRIMARY KEY, code_hash TEXT NOT NULL, expires_at INTEGER NOT NULL, sent_at INTEGER NOT NULL, tries INTEGER NOT NULL DEFAULT 0)");
    sql.exec("CREATE TABLE IF NOT EXISTS rate_limits (bucket TEXT PRIMARY KEY, hits INTEGER NOT NULL, resets_at INTEGER NOT NULL)");
    sql.exec("CREATE TABLE IF NOT EXISTS credentials (id TEXT PRIMARY KEY, account_id TEXT NOT NULL, public_key BLOB NOT NULL, counter INTEGER NOT NULL, transports TEXT NOT NULL, created_at TEXT NOT NULL)");
    sql.exec("CREATE INDEX IF NOT EXISTS credentials_by_account ON credentials(account_id)");
    sql.exec("CREATE TABLE IF NOT EXISTS challenges (id TEXT PRIMARY KEY, challenge TEXT NOT NULL, kind TEXT NOT NULL, account_id TEXT, expires_at INTEGER NOT NULL)");
    sql.exec("CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, account_id TEXT NOT NULL, expires_at INTEGER NOT NULL, created_at TEXT NOT NULL)");
    sql.exec("CREATE INDEX IF NOT EXISTS sessions_by_account ON sessions(account_id)");
    sql.exec("CREATE TABLE IF NOT EXISTS account_credits (account_id TEXT NOT NULL, key_hash TEXT NOT NULL, key_box TEXT NOT NULL, linked_at TEXT NOT NULL, PRIMARY KEY(account_id, key_hash))");
    sql.exec("CREATE INDEX IF NOT EXISTS account_credits_by_key ON account_credits(key_hash)");
    this.schemaReady = true;
  }

  private user(emailHash: string) {
    this.schema();
    return this.ctx.storage.sql.exec<{ id: string; email_box: string; created_at: string }>(
      "SELECT id, email_box, created_at FROM users WHERE email_hash = ?", emailHash,
    ).toArray()[0] ?? null;
  }

  private useLimit(bucket: string, max: number, windowMs: number, now: number): boolean {
    const row = this.ctx.storage.sql.exec<{ hits: number; resets_at: number }>("SELECT hits, resets_at FROM rate_limits WHERE bucket = ?", bucket).toArray()[0];
    if (!row || row.resets_at <= now) {
      this.ctx.storage.sql.exec("INSERT INTO rate_limits(bucket, hits, resets_at) VALUES (?, 1, ?) ON CONFLICT(bucket) DO UPDATE SET hits = 1, resets_at = excluded.resets_at", bucket, now + windowMs);
      return true;
    }
    if (row.hits >= max) return false;
    this.ctx.storage.sql.exec("UPDATE rate_limits SET hits = hits + 1 WHERE bucket = ?", bucket);
    return true;
  }

  startEmailCode(emailHash: string, codeHash: string, ipHash: string, now: number): boolean {
    this.schema();
    this.ctx.storage.sql.exec("DELETE FROM email_codes WHERE expires_at <= ?", now);
    this.ctx.storage.sql.exec("DELETE FROM rate_limits WHERE resets_at <= ?", now);
    const prior = this.ctx.storage.sql.exec<{ sent_at: number }>("SELECT sent_at FROM email_codes WHERE email_hash = ?", emailHash).toArray()[0];
    if (prior && prior.sent_at > now - 60_000) return false;
    if (!this.useLimit(`email:${emailHash}`, 5, 60 * 60_000, now)) return false;
    if (!this.useLimit(`ip:${ipHash}`, 20, 60 * 60_000, now)) return false;
    this.ctx.storage.sql.exec(
      "INSERT INTO email_codes(email_hash, code_hash, expires_at, sent_at, tries) VALUES (?, ?, ?, ?, 0) ON CONFLICT(email_hash) DO UPDATE SET code_hash = excluded.code_hash, expires_at = excluded.expires_at, sent_at = excluded.sent_at, tries = 0",
      emailHash, codeHash, now + 10 * 60_000, now,
    );
    return true;
  }

  cancelEmailCode(emailHash: string, codeHash: string) {
    this.schema();
    this.ctx.storage.sql.exec("DELETE FROM email_codes WHERE email_hash = ? AND code_hash = ?", emailHash, codeHash);
  }

  allowAttempt(bucket: string, max: number, windowMs: number, now: number) {
    this.schema();
    this.ctx.storage.sql.exec("DELETE FROM rate_limits WHERE resets_at <= ?", now);
    return this.useLimit(`attempt:${bucket}`, max, windowMs, now);
  }

  confirmEmailCode(emailHash: string, codeHash: string, emailBox: string, now: number, accountId: string): { id: string; emailBox: string; createdAt: string } | null {
    this.schema();
    const row = this.ctx.storage.sql.exec<CodeRow>("SELECT code_hash AS codeHash, expires_at AS expiresAt, sent_at AS sentAt, tries FROM email_codes WHERE email_hash = ?", emailHash).toArray()[0];
    if (!row || row.expiresAt < now || row.tries >= 5) {
      this.ctx.storage.sql.exec("DELETE FROM email_codes WHERE email_hash = ?", emailHash);
      return null;
    }
    if (row.codeHash !== codeHash) {
      this.ctx.storage.sql.exec("UPDATE email_codes SET tries = tries + 1 WHERE email_hash = ?", emailHash);
      return null;
    }
    this.ctx.storage.sql.exec("DELETE FROM email_codes WHERE email_hash = ?", emailHash);
    let user = this.user(emailHash);
    const at = new Date(now).toISOString();
    if (!user) {
      this.ctx.storage.sql.exec("INSERT INTO users(id, email_hash, email_box, created_at, last_seen) VALUES (?, ?, ?, ?, ?)", accountId, emailHash, emailBox, at, at);
      user = { id: accountId, email_box: emailBox, created_at: at };
    } else {
      this.ctx.storage.sql.exec("UPDATE users SET last_seen = ? WHERE id = ?", at, user.id);
    }
    return { id: user.id, emailBox: user.email_box, createdAt: user.created_at };
  }

  accountForEmail(emailHash: string) {
    this.schema();
    const user = this.user(emailHash);
    return user ? { id: user.id, emailBox: user.email_box, createdAt: user.created_at } : null;
  }

  credentialRows(accountId: string): PasskeyRow[] {
    this.schema();
    return this.ctx.storage.sql.exec<{ id: string; account_id: string; public_key: ArrayBuffer; counter: number; transports: string }>(
      "SELECT id, account_id, public_key, counter, transports FROM credentials WHERE account_id = ?", accountId,
    ).toArray().map((r) => ({ id: r.id, accountId: r.account_id, publicKey: r.public_key, counter: r.counter, transports: JSON.parse(r.transports) as string[] }));
  }

  credentialById(id: string): PasskeyRow | null {
    this.schema();
    const r = this.ctx.storage.sql.exec<{ id: string; account_id: string; public_key: ArrayBuffer; counter: number; transports: string }>(
      "SELECT id, account_id, public_key, counter, transports FROM credentials WHERE id = ?", id,
    ).toArray()[0];
    return r ? { id: r.id, accountId: r.account_id, publicKey: r.public_key, counter: r.counter, transports: JSON.parse(r.transports) as string[] } : null;
  }

  storeChallenge(id: string, challenge: string, kind: "register" | "login", accountId: string | null, expiresAt: number) {
    this.schema();
    this.ctx.storage.sql.exec("DELETE FROM challenges WHERE expires_at <= ?", Date.now());
    this.ctx.storage.sql.exec("INSERT INTO challenges(id, challenge, kind, account_id, expires_at) VALUES (?, ?, ?, ?, ?)", id, challenge, kind, accountId, expiresAt);
  }

  takeChallenge(id: string, kind: "register" | "login", accountId: string | null, now: number): ChallengeRow | null {
    this.schema();
    const r = this.ctx.storage.sql.exec<{ challenge: string; kind: "register" | "login"; account_id: string | null; expires_at: number }>(
      "SELECT challenge, kind, account_id, expires_at FROM challenges WHERE id = ?", id,
    ).toArray()[0];
    this.ctx.storage.sql.exec("DELETE FROM challenges WHERE id = ?", id);
    if (!r || r.kind !== kind || r.expires_at < now || r.account_id !== accountId) return null;
    return { challenge: r.challenge, kind: r.kind, accountId: r.account_id, expiresAt: r.expires_at };
  }

  saveCredential(row: PasskeyRow) {
    this.schema();
    this.ctx.storage.sql.exec("INSERT INTO credentials(id, account_id, public_key, counter, transports, created_at) VALUES (?, ?, ?, ?, ?, ?)", row.id, row.accountId, row.publicKey, row.counter, JSON.stringify(row.transports), new Date().toISOString());
  }

  updateCounter(id: string, counter: number) {
    this.schema();
    this.ctx.storage.sql.exec("UPDATE credentials SET counter = ? WHERE id = ?", counter, id);
  }

  createSession(tokenHash: string, accountId: string, expiresAt: number, now: number) {
    this.schema();
    this.ctx.storage.sql.exec("DELETE FROM sessions WHERE expires_at <= ?", now);
    if (!this.ctx.storage.sql.exec("SELECT 1 FROM users WHERE id = ?", accountId).toArray().length) return false;
    this.ctx.storage.sql.exec("INSERT INTO sessions(token_hash, account_id, expires_at, created_at) VALUES (?, ?, ?, ?)", tokenHash, accountId, expiresAt, new Date(now).toISOString());
    this.ctx.storage.sql.exec("UPDATE users SET last_seen = ? WHERE id = ?", new Date(now).toISOString(), accountId);
    return true;
  }

  sessionAccount(tokenHash: string, now: number) {
    this.schema();
    const r = this.ctx.storage.sql.exec<{ account_id: string }>("SELECT account_id FROM sessions WHERE token_hash = ? AND expires_at > ?", tokenHash, now).toArray()[0];
    if (!r) {
      this.ctx.storage.sql.exec("DELETE FROM sessions WHERE token_hash = ? AND expires_at <= ?", tokenHash, now);
      return null;
    }
    const user = this.ctx.storage.sql.exec<{ id: string; email_box: string; created_at: string }>("SELECT id, email_box, created_at FROM users WHERE id = ?", r.account_id).toArray()[0];
    return user ? { id: user.id, emailBox: user.email_box, createdAt: user.created_at } : null;
  }

  revokeSession(tokenHash: string) {
    this.schema();
    this.ctx.storage.sql.exec("DELETE FROM sessions WHERE token_hash = ?", tokenHash);
  }

  linkCredit(accountId: string, keyHash: string, keyBox: string): boolean {
    this.schema();
    if (!this.ctx.storage.sql.exec("SELECT 1 FROM users WHERE id = ?", accountId).toArray().length) return false;
    const owner = this.ctx.storage.sql.exec<{ account_id: string }>("SELECT account_id FROM account_credits WHERE key_hash = ?", keyHash).toArray()[0];
    if (owner && owner.account_id !== accountId) return false;
    this.ctx.storage.sql.exec("INSERT INTO account_credits(account_id, key_hash, key_box, linked_at) VALUES (?, ?, ?, ?) ON CONFLICT(account_id, key_hash) DO UPDATE SET key_box = excluded.key_box", accountId, keyHash, keyBox, new Date().toISOString());
    return true;
  }

  creditKeys(accountId: string) {
    this.schema();
    return this.ctx.storage.sql.exec<{ key_hash: string; key_box: string }>("SELECT key_hash, key_box FROM account_credits WHERE account_id = ? ORDER BY linked_at", accountId).toArray().map((r) => ({ keyHash: r.key_hash, keyBox: r.key_box }));
  }

  async deleteAccount(accountId: string) {
    this.schema();
    // Deleting the account never deletes or transfers paid credit balances; it only removes this login and its links.
    const user = this.ctx.storage.sql.exec<{ email_hash: string }>("SELECT email_hash FROM users WHERE id = ?", accountId).toArray()[0];
    if (user) {
      this.ctx.storage.sql.exec("DELETE FROM email_codes WHERE email_hash = ?", user.email_hash);
      this.ctx.storage.sql.exec("DELETE FROM rate_limits WHERE bucket = ?", `email:${user.email_hash}`);
    }
    this.ctx.storage.sql.exec("DELETE FROM challenges WHERE account_id = ?", accountId);
    this.ctx.storage.sql.exec("DELETE FROM sessions WHERE account_id = ?", accountId);
    this.ctx.storage.sql.exec("DELETE FROM credentials WHERE account_id = ?", accountId);
    this.ctx.storage.sql.exec("DELETE FROM account_credits WHERE account_id = ?", accountId);
    this.ctx.storage.sql.exec("DELETE FROM users WHERE id = ?", accountId);
  }
}
