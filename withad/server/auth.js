import crypto from 'node:crypto'; import { promisify } from 'node:util'; import { get, run } from './db.js';
const scrypt = promisify(crypto.scrypt), DAY = 86400000;
export const id = (n = 12) => crypto.randomBytes(n).toString('base64url').replace(/[-_]/g, 'x').toLowerCase();
export const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
export async function hashPw(pw) { const salt = crypto.randomBytes(16).toString('hex'); return `${salt}:${(await scrypt(pw, salt, 64)).toString('hex')}`; }
export async function checkPw(pw, stored) { const [salt, h] = (stored || 'x:' + '0'.repeat(128)).split(':'); return crypto.timingSafeEqual(await scrypt(pw, salt, 64), Buffer.from(h, 'hex')); }
export function login(res, user) { const t = crypto.randomBytes(32).toString('base64url'); run('INSERT INTO sessions VALUES(?,?,?)', sha(t), user.id, Date.now() + 30 * DAY); res.cookie('wa', t, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: 30 * DAY, path: '/' }); }
export const cookie = (req) => (req.headers.cookie || '').split(/;\s*/).find((c) => c.startsWith('wa='))?.slice(3);
export function user(req, _res, next) { const t = cookie(req); if (t) { const u = get('SELECT u.id,u.email,u.name,u.role,u.customer,u.created FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=? AND s.expires>?', sha(t), Date.now()); if (u) req.user = u; } next(); }
export async function seedOwner() {
  const email = (process.env.OWNER_EMAIL || '').toLowerCase().trim(), pw = process.env.OWNER_PASSWORD; if (!email || !pw) return;
  if (pw.length < 10) { console.error('OWNER_PASSWORD must be at least 10 characters; owner account not created.'); return; }
  const u = get('SELECT id,role FROM users WHERE email=?', email);
  if (!u) run('INSERT INTO users(id,email,name,pw,role,created) VALUES(?,?,?,?,?,?)', id(), email, 'Ad', await hashPw(pw), 'owner', Date.now());
  // An ordinary sign-up can't become the owner: the password from the server settings replaces theirs.
  else if (u.role !== 'owner') { run("UPDATE users SET role='owner',pw=? WHERE id=?", await hashPw(pw), u.id); run('DELETE FROM sessions WHERE user_id=?', u.id); }
}
const KEY = () => { const k = process.env.ENCRYPTION_KEY; return k && k.length >= 16 ? crypto.createHash('sha256').update('withad:' + k).digest() : null; };
export const canSeal = () => !!KEY();
export function seal(s) { const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', KEY(), iv), b = Buffer.concat([c.update(s, 'utf8'), c.final()]); return [iv, c.getAuthTag(), b].map((x) => x.toString('base64')).join('.'); }
export function open(s) { const [iv, tag, b] = s.split('.').map((x) => Buffer.from(x, 'base64')), d = crypto.createDecipheriv('aes-256-gcm', KEY(), iv); d.setAuthTag(tag); return Buffer.concat([d.update(b), d.final()]).toString('utf8'); }
const hits = new Map(); setInterval(() => { const n = Date.now(); for (const [k, v] of hits) if (v.until < n) hits.delete(k); }, 60000).unref();
export function limited(key, max, ms) { const n = Date.now(); let h = hits.get(key); if (!h || h.until < n) hits.set(key, (h = { n: 0, until: n + ms })); return ++h.n > max; }
