/**
 * Visiting Faculty Management – Google Apps Script backend (Google Sheets as database)
 *
 * SETUP (one time):
 * 1. Create a new Google Sheet. Extensions → Apps Script. Paste this whole file into Code.gs.
 * 2. Edit ADMIN_EMAIL / ADMIN_PASSWORD below.
 * 3. Select function "setup" in the toolbar and click Run (allow permissions).
 *    It creates all tabs and the admin account, and a random signing secret.
 * 4. Deploy → New deployment → Web app → Execute as: Me, Who has access: Anyone → Deploy.
 *    Copy the Web app URL into config.js of the GitHub Pages site.
 * 5. After first login, change the admin password in the app and clear ADMIN_PASSWORD here.
 * When you change this code: Deploy → Manage deployments → Edit → Version: New version.
 */

const ADMIN_EMAIL = 'iipsmcabca@gmail.com'; // main (super) administrator
const ADMIN_PASSWORD = ''; // set only while running setup(), then clear it again (never commit a real password)
const DEPTS = ['IIPS', 'SCSIT', 'SATHM', 'SOE']; // department codes (must match the website's list)
const SCHEMA_VERSION = '12';
const SESSION_HOURS = 12;
const SITE_URL = 'https://iipsmcabca.github.io/visiting-faculty-bill-davv/'; // used in password-reset e-mails
const RESET_MINUTES = 30;

const TABLES = {
  Users: ['id', 'name', 'email', 'password_hash', 'salt', 'role', 'status', 'reset_requested', 'created_at',
    'phone', 'designation', 'organization', 'qualification', 'specialization', 'experience_years', 'address',
    'pan', 'bank_name', 'account_no', 'ifsc', 'updated_at', 'dept', 'must_change', 'token_version', 'aadhaar', 'uvfin', 'tds_percent',
    'programs', 'created_by', // programs: Program Incharge (role 'pi') scope, comma separated; empty = all programmes
    'kind', // kind = 'staff': registered as Program Incharge / staff – no bill details, never allotted subjects or billed
    'salutation'], // Dr. / Prof. / Mr. / Ms. / Mrs. / CA. – printed before the name on the bill
  Subjects: ['id', 'code', 'name', 'program', 'semester', 'created_at', 'dept'],
  // new columns are always added at the END so existing rows stay aligned
  Appointments: ['id', 'faculty_id', 'subject_id', 'session', 'rate_per_lecture', 'max_lectures', 'letter_no', 'status', 'created_at',
    'section', 'type', 'rate_per_hour', 'updated_by'],
  Lectures: ['id', 'appointment_id', 'lecture_date', 'hours', 'topic', 'status', 'remarks', 'created_at', 'start_time', 'end_time', 'entered_by'],
  Bills: ['id', 'faculty_id', 'period_from', 'period_to', 'total_lectures', 'total_amount', 'status', 'created_at', 'dept',
    'month', 'session', 'total_hours', 'generated_by'],
  // A faculty member can teach in several departments: one row per (faculty, department), each approved separately
  Memberships: ['id', 'user_id', 'dept', 'status', 'created_at', 'decided_by', 'decided_at', 'active', 'active_by', 'active_at',
    'pi', 'pi_programs', 'pi_by', 'pi_at'], // pi = TRUE: this registered user is a Program Incharge in this department
  BillItems: ['bill_id', 'lecture_id', 'amount'],
  Audit: ['at', 'user_id', 'email', 'dept', 'action', 'detail'],
  // one-time reset links: only a SHA-256 fingerprint of the link is stored
  PasswordResets: ['token_hash', 'user_id', 'expires', 'used', 'created_at'],
};
const NUMERIC = ['token_version', 'user_id', 'id', 'faculty_id', 'subject_id', 'appointment_id', 'bill_id', 'lecture_id', 'rate_per_lecture', 'max_lectures',
  'hours', 'total_lectures', 'total_amount', 'amount', 'experience_years', 'rate_per_hour', 'total_hours'];

// ================= setup =================
function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(TABLES).forEach((name) => {
    let sh = ss.getSheetByName(name);
    if (!sh) sh = ss.insertSheet(name);
    const cols = TABLES[name];
    sh.getRange(1, 1, 1, cols.length).setValues([cols]).setFontWeight('bold');
    sh.getRange(1, 1, sh.getMaxRows(), cols.length).setNumberFormat('@'); // keep everything as text
    sh.setFrozenRows(1);
  });
  const def = ss.getSheetByName('Sheet1');
  if (def && def.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(def);
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('SECRET')) props.setProperty('SECRET', Utilities.getUuid() + Utilities.getUuid());
  const users = rows('Users');
  if (!users.some((u) => u.role === 'admin')) {
    const why = pwProblem(ADMIN_PASSWORD, ADMIN_EMAIL);
    if (why) throw new Error('ADMIN_PASSWORD: ' + why);
    const salt = Utilities.getUuid();
    insert('Users', { name: 'Administrator', email: ADMIN_EMAIL.toLowerCase(), password_hash: hashPw(ADMIN_PASSWORD, salt), salt,
      role: 'admin', status: 'approved', reset_requested: 'FALSE', created_at: now() });
    Logger.log('Admin created: ' + ADMIN_EMAIL);
  } else Logger.log('Admin already exists');
}

// Writes header rows for any new columns (runs once after an upgrade)
function ensureSchema() {
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty('SCHEMA') === SCHEMA_VERSION) return;
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(TABLES).forEach((name) => {
    let sh = ss.getSheetByName(name);
    if (!sh) {
      if (name === 'Users') throw new Error('Tab "Users" is missing. Run setup() in the Apps Script editor.');
      sh = ss.insertSheet(name);
      sh.setFrozenRows(1);
    }
    const cols = TABLES[name];
    sh.getRange(1, 1, 1, cols.length).setValues([cols]).setFontWeight('bold');
    sh.getRange(1, 1, sh.getMaxRows(), cols.length).setNumberFormat('@');
  });
  // v4: give every existing faculty member a department membership (from their old dept/status)
  CACHE = {};
  rows('Users').filter((u) => u.role === 'faculty').forEach((u) => {
    if (rows('Memberships').some((mb) => mb.user_id === u.id)) return;
    if (u.dept) insert('Memberships', { user_id: u.id, dept: u.dept, status: u.status === 'approved' ? 'approved' : (u.status === 'rejected' ? 'rejected' : 'pending'), created_at: now() });
    if (u.status === 'pending') update('Users', u, { status: 'approved' }); // account active; approval is now per department
  });
  // v12: department IMS renamed to SCSIT (School of Computer Science & Information Technology)
  CACHE = {};
  ['Users', 'Subjects', 'Bills', 'Memberships', 'Audit'].forEach((t) => rows(t).forEach((r) => { if (r.dept === 'IMS') update(t, r, { dept: 'SCSIT' }); }));
  rows('Appointments').forEach((a) => { if (String(a.letter_no || '').indexOf('IMS/') === 0) update('Appointments', a, { letter_no: 'SCSIT/' + a.letter_no.slice(4) }); });
  CACHE = {};
  props.setProperty('SCHEMA', SCHEMA_VERSION);
}

// One-time: change the existing super admin's login e-mail to ADMIN_EMAIL (password stays the same).
// Select "updateSuperAdminEmail" in the toolbar and click Run.
// ===== Run from the Apps Script editor =====
// 1) authorizeEmail: run once so the script may send reset e-mails (sends a test e-mail to ADMIN_EMAIL).
function authorizeEmail() {
  MailApp.sendEmail(ADMIN_EMAIL, 'Visiting Faculty Management – e-mail is working',
    'Password-reset e-mails can now be sent from this account. Remaining e-mails today: ' + MailApp.getRemainingDailyQuota());
  Logger.log('Test e-mail sent to ' + ADMIN_EMAIL);
}
// 2) resetSuperAdminPassword: if the main administrator forgets the password.
//    Shows a temporary password in the Execution log (visible only to whoever runs this here).
//    Sign in with it; you will be asked to set a new password immediately.
function resetSuperAdminPassword() {
  CACHE = {};
  const sup = rows('Users').find((u) => isSuper(u));
  if (!sup) throw new Error('No super admin with e-mail ' + ADMIN_EMAIL + '. Run updateSuperAdminEmail() first.');
  const temp = tempPassword();
  setPassword(sup, temp, true);
  CacheService.getScriptCache().remove('fail:' + sup.email);
  audit(sup, 'super_password_reset_from_editor', '');
  Logger.log('Temporary password for ' + sup.email + ':  ' + temp + '   (sign in, then set a new password)');
}

function updateSuperAdminEmail() {
  CACHE = {};
  const email = ADMIN_EMAIL.toLowerCase().trim();
  const sup = rows('Users').find((u) => isSuper(u)) || rows('Users').find((u) => u.role === 'admin' && !u.dept);
  if (!sup) throw new Error('No super admin found. Run setup() first.');
  const clash = rows('Users').find((u) => u.email === email && u.id !== sup.id);
  if (clash) throw new Error(email + ' is already used by another account (id ' + clash.id + ').');
  update('Users', sup, { email });
  Logger.log('Super admin e-mail is now ' + email);
}

// ================= HTTP entry =================
function doGet() { return json({ ok: true, service: 'VFMS', schema: SCHEMA_VERSION }); }

function doPost(e) {
  let req;
  try { req = JSON.parse(e.postData.contents); } catch (err) { return json({ error: 'Bad request', status: 400 }); }
  const lock = LockService.getScriptLock();
  const write = req.method && req.method !== 'GET';
  try {
    if (write) lock.waitLock(20000);
    CACHE = {};
    ensureSchema();
    const out = route(req.method || 'GET', req.path || '', req.body || {}, req.query || {}, req.token, String(req.dept || '').toUpperCase().replace(/^IMS$/, 'SCSIT'), String(req.as || ''));
    return json(out);
  } catch (err) {
    if (err && err.http) return json(Object.assign({ error: err.message, status: err.http }, err.extra || {}));
    console.error(err);
    return json({ error: 'Server error: ' + (err && err.message), status: 500 });
  } finally {
    if (write) lock.releaseLock();
  }
}

function json(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function fail(msg, code, extra) { const e = new Error(msg); e.http = code || 400; e.extra = extra; throw e; }
// Never reveal which department an account belongs to
const WRONG_DEPT = 'This account cannot sign in to the selected department. You may have chosen the wrong department, or some details may differ.';

// ================= sheet helpers =================
let CACHE = {};
function sheet(name) { return SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name); }
function rows(name) {
  if (CACHE[name]) return CACHE[name];
  const sh = sheet(name), cols = TABLES[name];
  const last = sh.getLastRow();
  const data = last < 2 ? [] : sh.getRange(2, 1, last - 1, cols.length).getDisplayValues();
  const out = data.map((r, i) => {
    const o = { _row: i + 2 };
    cols.forEach((c, j) => {
      let v = NUMERIC.includes(c) ? (r[j] === '' ? null : Number(r[j])) : r[j];
      if (c === 'dept') v = String(v || '').trim().toUpperCase();
      if (c === 'email' || c === 'role' || c === 'status') v = String(v || '').trim().toLowerCase();
      o[c] = v;
    });
    return o;
  }).filter((o) => o[cols[0]] !== null && o[cols[0]] !== '');
  CACHE[name] = out;
  return out;
}
function safe(v) {
  if (v === null || v === undefined) return '';
  v = String(v);
  return /^[=+\-@]/.test(v) ? "'" + v : v; // block formula injection
}
function nextId(name) {
  // ids of deleted users are never given out again (old sessions and records must not point to a new person)
  const used = name === 'Users' ? Number(PropertiesService.getScriptProperties().getProperty('LAST_USER_ID') || 0) : 0;
  return rows(name).reduce((m, r) => Math.max(m, r.id || 0), used) + 1;
}
function insert(name, obj) {
  const cols = TABLES[name];
  if (cols[0] === 'id' && !obj.id) obj.id = nextId(name);
  sheet(name).appendRow(cols.map((c) => safe(obj[c])));
  delete CACHE[name];
  return obj;
}
function update(name, row, patch) {
  const cols = TABLES[name], sh = sheet(name);
  Object.keys(patch).forEach((k) => {
    const j = cols.indexOf(k);
    if (j >= 0) sh.getRange(row._row, j + 1).setValue(safe(patch[k]));
  });
  delete CACHE[name];
}
function removeRows(name, predicate) {
  const sh = sheet(name);
  const targets = rows(name).filter(predicate).map((r) => r._row).sort((a, b) => b - a);
  targets.forEach((r) => sh.deleteRow(r));
  delete CACHE[name];
  return targets.length;
}
// Permanently deletes a login with its department memberships and reset links. The Audit tab is kept.
function deleteUser(u) {
  PropertiesService.getScriptProperties().setProperty('LAST_USER_ID', String(nextId('Users') - 1));
  removeRows('PasswordResets', (r) => r.user_id === u.id);
  removeRows('Memberships', (mb) => mb.user_id === u.id);
  removeRows('Users', (r) => r.id === u.id);
}
function byId(name, id) { return rows(name).find((r) => r.id === Number(id)); }
function now() { return new Date().toISOString(); }
function today() { return Utilities.formatDate(new Date(), 'Asia/Kolkata', 'yyyy-MM-dd'); }

// ================= auth =================
// Password hashing: PBKDF2-HMAC-SHA256, 1000 iterations, per-user random salt.
// Stored as "pbkdf2$<iterations>$<base64>". Old plain SHA-256 hashes are accepted once and upgraded at next login.
const PBKDF2_ITER = 1000;
function bytes(str) { return Utilities.newBlob(str).getBytes(); }
function pbkdf2(pw, salt, iter) {
  const key = bytes(pw);
  let u = Utilities.computeHmacSha256Signature(bytes(salt).concat([0, 0, 0, 1]), key);
  const t = u.slice();
  for (let i = 1; i < iter; i++) {
    u = Utilities.computeHmacSha256Signature(u, key);
    for (let j = 0; j < t.length; j++) t[j] ^= u[j];
  }
  return Utilities.base64Encode(t);
}
function hashPw(pw, salt) { return 'pbkdf2$' + PBKDF2_ITER + '$' + pbkdf2(String(pw), salt, PBKDF2_ITER); }
function legacyHash(pw, salt) {
  return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + '|' + pw, Utilities.Charset.UTF_8));
}
function checkPw(user, pw) {
  const stored = String(user.password_hash || '');
  if (stored.indexOf('pbkdf2$') === 0) {
    const parts = stored.split('$');
    return safeEqual(pbkdf2(String(pw), user.salt, Number(parts[1])), parts[2]);
  }
  if (stored && safeEqual(legacyHash(pw, user.salt), stored)) { // upgrade old hash
    const salt = Utilities.getUuid();
    update('Users', user, { password_hash: hashPw(pw, salt), salt });
    return true;
  }
  return false;
}
function safeEqual(a, b) {
  a = String(a); b = String(b);
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}
// Lock an e-mail for 15 minutes after 5 wrong passwords
function tooManyAttempts(email) { return Number(CacheService.getScriptCache().get('fail:' + email) || 0) >= 5; }
function recordFail(email) {
  const c = CacheService.getScriptCache(), k = 'fail:' + email;
  c.put(k, String(Number(c.get(k) || 0) + 1), 900);
}
function clearFails(email) { CacheService.getScriptCache().remove('fail:' + email); }
function sign(data) {
  const secret = PropertiesService.getScriptProperties().getProperty('SECRET');
  return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(data, secret));
}
function makeToken(u) {
  const p = Utilities.base64EncodeWebSafe(JSON.stringify({ id: u.id, v: u.token_version || 0, exp: Date.now() + SESSION_HOURS * 3600e3 }));
  return p + '.' + sign(p);
}
function currentUser(token, role) {
  if (!token) fail('Not signed in', 401);
  const [p, s] = String(token).split('.');
  if (!p || !s || !safeEqual(sign(p), s)) fail('Session expired, sign in again', 401);
  const payload = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(p)).getDataAsString());
  if (payload.exp < Date.now()) fail('Session expired, sign in again', 401);
  const u = byId('Users', payload.id);
  if (!u || u.status !== 'approved') fail('Account not found', 401);
  if ((payload.v || 0) !== (u.token_version || 0)) fail('Your password was changed. Please sign in again.', 401);
  if (role && u.role !== role) fail('Not allowed', 403);
  return u;
}
// ---- strong password rules ----
const COMMON_PW = ['password', 'passw0rd', '12345678', '123456789', 'qwerty', 'iloveyou', 'admin', 'welcome', 'iips', 'davv', 'indore', 'faculty'];
function pwProblem(pw, email) {
  pw = String(pw || '');
  if (pw.length < 10) return 'Password must be at least 10 characters';
  if (pw.length > 128) return 'Password is too long';
  if (!/[a-z]/.test(pw) || !/[A-Z]/.test(pw) || !/[0-9]/.test(pw) || !/[^A-Za-z0-9]/.test(pw))
    return 'Password must include upper-case, lower-case, a number and a symbol';
  const low = pw.toLowerCase();
  if (COMMON_PW.some((w) => low.indexOf(w) >= 0)) return 'Password is too easy to guess';
  const local = String(email || '').toLowerCase().split('@')[0];
  if (local.length >= 4 && low.indexOf(local) >= 0) return 'Password must not contain your e-mail name';
  if (/(.)\1\1\1/.test(pw)) return 'Password must not repeat the same character 4 times';
  return '';
}
function requireStrong(pw, email) { const w = pwProblem(pw, email); if (w) fail(w); }
function tempPassword() {
  const h = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
  const up = 'ABCDEFGHJKLMNPQRSTUVWXYZ', sym = '!@#$%*?';
  const pick = (set, i) => set[parseInt(h.substr(i, 2), 16) % set.length];
  return 'Vf' + pick(up, 0) + h.substr(2, 8) + pick(sym, 10) + pick(up, 12) + (parseInt(h.substr(14, 2), 16) % 90 + 10);
}
function setPassword(u, pw, mustChange) {
  const salt = Utilities.getUuid();
  update('Users', u, { password_hash: hashPw(pw, salt), salt, must_change: mustChange ? 'TRUE' : 'FALSE',
    token_version: (u.token_version || 0) + 1, reset_requested: 'FALSE' }); // old sessions stop working
}
function isSuper(u) { return !!u && u.role === 'admin' && u.email === ADMIN_EMAIL.toLowerCase().trim(); }
function audit(u, action, detail) {
  try {
    insert('Audit', { at: now(), user_id: u ? u.id : '', email: u ? u.email : '', dept: u ? (u.dept || (isSuper(u) ? 'ALL' : '')) : '', action, detail: String(detail || '').slice(0, 300) });
  } catch (e) { console.error('audit failed', e); }
}
// ---- e-mailed reset links ----
function sha256(str) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, str, Utilities.Charset.UTF_8)
    .map((x) => ('0' + (x & 255).toString(16)).slice(-2)).join('');
}
function sendResetEmail(u) {
  if (MailApp.getRemainingDailyQuota() < 1) throw new Error('daily e-mail quota used up');
  const tok = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
  // older unused links for this user stop working
  rows('PasswordResets').filter((r) => r.user_id === u.id && r.used !== 'TRUE').forEach((r) => update('PasswordResets', r, { used: 'TRUE' }));
  insert('PasswordResets', { token_hash: sha256(tok), user_id: u.id, expires: new Date(Date.now() + RESET_MINUTES * 60e3).toISOString(), used: 'FALSE', created_at: now() });
  const link = SITE_URL + '#/reset/' + tok;
  const text = 'Dear ' + u.name + ',\n\nWe received a request to reset your password for Unified Visiting Faculty Management, DAVV.\n\n'
    + 'Open this link to set a new password (valid for ' + RESET_MINUTES + ' minutes, works once):\n' + link + '\n\n'
    + 'If you did not ask for this, ignore this e-mail – your password will not change.\n\nDAVV, Indore';
  const html = '<p>Dear ' + escHtml(u.name) + ',</p><p>We received a request to reset your password for <b>Unified Visiting Faculty Management, DAVV</b>.</p>'
    + '<p><a href="' + link + '" style="background:#0052d4;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none;display:inline-block">Set a new password</a></p>'
    + '<p style="color:#555">The link is valid for ' + RESET_MINUTES + ' minutes and works once. If you did not ask for this, ignore this e-mail – your password will not change.</p><p>DAVV, Indore</p>';
  MailApp.sendEmail({ to: u.email, subject: 'Reset your password – Visiting Faculty Management, DAVV', body: text, htmlBody: html, name: 'DAVV Visiting Faculty' });
  audit(u, 'reset_link_sent', '');
}
function escHtml(v) { return String(v || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

// ---- department memberships (faculty) ----
function membership(userId, dept) { return rows('Memberships').find((mb) => mb.user_id === userId && mb.dept === dept); }
function memberships(userId) { return rows('Memberships').filter((mb) => mb.user_id === userId).map((mb) => ({ dept: mb.dept, status: mb.status, pi: mb.pi === 'TRUE' && mb.status === 'approved', programs: progList(mb.pi_programs) })); }
// Program Incharge access of a signed-in user in department D: null, or { programs: [...] } (empty list = every programme)
function piAccess(u, D) {
  if (!u || !D) return null;
  if (u.role === 'pi') return u.dept === D ? { programs: progList(u.programs) } : null; // older separate PI logins
  if (u.role !== 'faculty') return null;
  const mb = membership(u.id, D);
  return mb && mb.status === 'approved' && mb.active !== 'FALSE' && mb.pi === 'TRUE' ? { programs: progList(mb.pi_programs) } : null;
}
function withPi(u, D) { const p = pub(u), a = piAccess(u, D); if (u.role === 'faculty') { p.pi = !!a; p.programs = a ? a.programs : []; p.kind = u.kind || ''; } return p; }
function requestJoin(u, dept) {
  const mb = membership(u.id, dept);
  if (mb) return mb.status;
  insert('Memberships', { user_id: u.id, dept, status: 'pending', created_at: now() });
  return 'requested';
}
function billDept(bl) { return bl.dept || (byId('Users', bl.faculty_id) || {}).dept || ''; }

// ---- input validation ----
function txt(v, max, label, required) {
  v = v == null ? '' : String(v).trim();
  if (required && !v) fail(label + ' is required');
  if (v.length > max) fail(label + ' is too long (max ' + max + ' characters)');
  return v;
}
function num(v, min, max, label, required) {
  if ((v === '' || v == null) && !required) return '';
  const n = Number(v);
  if (!isFinite(n) || n < min || n > max) fail(label + ' must be between ' + min + ' and ' + max);
  return n;
}
function limitHit(key, max, seconds) {
  const c = CacheService.getScriptCache(), n = Number(c.get(key) || 0);
  if (n >= max) return true;
  c.put(key, String(n + 1), seconds);
  return false;
}
const pub = (u) => ({ id: u.id, name: u.name, email: u.email, role: u.role, status: u.status, dept: u.role === 'admin' || u.role === 'pi' ? (u.dept || '') : '',
  super: isSuper(u), must_change: u.must_change === 'TRUE', programs: u.role === 'pi' ? progList(u.programs) : [] });
// Program Incharge scope: list of programme names (empty list = every programme of the department)
function progList(v) { return String(v || '').split(',').map((x) => x.trim()).filter(Boolean); }
function inScope(u, program) {
  if (!u || u.role !== 'pi') return true;
  const l = progList(u.programs).map((x) => x.toLowerCase());
  return !l.length || l.indexOf(String(program || '').trim().toLowerCase()) >= 0;
}
const mask = (v, keep) => { keep = keep || 4; v = v || ''; return v ? '•'.repeat(Math.max(0, v.length - keep)) + v.slice(-keep) : ''; };
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SALUTATIONS = ['', 'Dr.', 'Prof.', 'Mr.', 'Ms.', 'Mrs.', 'CA.'];
const MONTH_LIMIT = 30000; // DAVV: a visiting faculty member is paid at most Rs 30,000 per month
const RATES = [200, 400, 800]; // per-hour rates used by the university
const TYPES = ['Theory', 'Practical'];
const SECTIONS = ['', 'A', 'B', 'C'];
// Academic session for a date: July–June, e.g. 2026-27
function sessionOf(day) {
  const y = Number(String(day).slice(0, 4)), mo = Number(String(day).slice(5, 7));
  const s = mo >= 7 ? y : y - 1;
  return s + '-' + String((s + 1) % 100).padStart(2, '0');
}
function currentSession() { return sessionOf(today()); }
function sessionOk(v) { const m = /^(\d{4})-(\d{2})$/.exec(v || ''); return !!m && (Number(m[1]) + 1) % 100 === Number(m[2]); }
function monthOk(v) { return /^\d{4}-(0[1-9]|1[0-2])$/.test(v || ''); }
function lastDay(month) { const y = Number(month.slice(0, 4)), mo = Number(month.slice(5, 7)); return month + '-' + String(new Date(Date.UTC(y, mo, 0)).getUTCDate()).padStart(2, '0'); }
// "HH:MM" → minutes; hours between start and end in 30-minute steps
function toMin(t) { const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(t || ''); return m ? Number(m[1]) * 60 + Number(m[2]) : -1; }
function hoursBetween(start, end) {
  const a = toMin(start), b = toMin(end);
  if (a < 0 || b < 0) fail('Enter start and end time (HH:MM)');
  if (b <= a) fail('End time must be after start time');
  const h = (b - a) / 60;
  if ((b - a) % 30) fail('Use 30-minute steps for start and end time');
  if (h > 8) fail('A session cannot be longer than 8 hours');
  return h;
}
// amount for one lecture: hourly rate × hours (older appointments: fixed rate per lecture)
function lectureAmount(l, a) { return a.rate_per_hour ? Math.round(Number(l.hours || 0) * Number(a.rate_per_hour) * 100) / 100 : Number(a.rate_per_lecture || 0); }
function suggestUvfin(name) {
  const base = (String(name || '').replace(/^(dr|mr|mrs|ms|prof)\.?\s+/i, '').toUpperCase().replace(/[^A-Z]/g, '') + 'XXXX').slice(0, 4);
  const taken = rows('Users').map((u) => u.uvfin);
  for (let i = 0; i < 50; i++) { const c = base + String(1000 + Math.floor(Math.random() * 9000)); if (taken.indexOf(c) < 0) return c; }
  fail('Could not create a UVFIN, try again');
}

// ================= joined views =================
function apptView(a) {
  const s = byId('Subjects', a.subject_id) || {}, u = byId('Users', a.faculty_id) || {};
  a = Object.assign({}, a, { dept: s.dept || u.dept || '' });
  const logged = rows('Lectures').filter((l) => l.appointment_id === a.id && l.status !== 'rejected').length;
  return Object.assign({}, a, { code: s.code, subject_name: s.name, program: s.program, semester: s.semester,
    faculty_name: u.name, faculty_email: u.email, faculty_uvfin: u.uvfin || '', lectures_logged: logged, type: a.type || 'Theory' });
}
function lectureView(l) {
  const a = byId('Appointments', l.appointment_id) || {}, s = byId('Subjects', a.subject_id) || {}, u = byId('Users', a.faculty_id) || {};
  const billed = rows('BillItems').some((b) => b.lecture_id === l.id);
  return Object.assign({}, l, { code: s.code, subject_name: s.name, program: s.program, semester: s.semester, section: a.section || '', session: a.session,
    faculty_name: u.name, faculty_id: a.faculty_id, rate_per_lecture: a.rate_per_lecture, rate_per_hour: a.rate_per_hour || '', type: a.type || 'Theory',
    amount: lectureAmount(l, a), billed, dept: s.dept || u.dept || '' });
}
const desc = (k) => (a, b) => String(b[k]).localeCompare(String(a[k])) || (b.id - a.id);
const clean = (o) => { const c = Object.assign({}, o); delete c._row; delete c.password_hash; delete c.salt; return c; };

// ================= router =================
const PROFILE_FIELDS = ['phone', 'designation', 'organization', 'qualification', 'specialization', 'experience_years', 'address', 'pan', 'bank_name', 'account_no', 'ifsc'];

// ---- details printed on the Annexure-IV bill (filled once at registration, editable in My Profile) ----
const VD = [[0,1,2,3,4,5,6,7,8,9],[1,2,3,4,0,6,7,8,9,5],[2,3,4,0,1,7,8,9,5,6],[3,4,0,1,2,8,9,5,6,7],[4,0,1,2,3,9,5,6,7,8],[5,9,8,7,6,0,4,3,2,1],[6,5,9,8,7,1,0,4,3,2],[7,6,5,9,8,2,1,0,4,3],[8,7,6,5,9,3,2,1,0,4],[9,8,7,6,5,4,3,2,1,0]];
const VP = [[0,1,2,3,4,5,6,7,8,9],[1,5,7,6,2,8,3,0,9,4],[5,8,0,3,7,9,6,1,4,2],[8,9,1,6,0,4,3,5,2,7],[9,4,5,3,1,2,6,8,7,0],[4,2,8,6,5,7,3,9,0,1],[2,7,9,3,8,0,6,4,1,5],[7,0,4,6,9,1,3,2,5,8]];
function aadhaarOk(n) { // 12 digits, not starting with 0/1, valid Verhoeff check digit
  if (!/^[2-9][0-9]{11}$/.test(n)) return false;
  let c = 0; n.split('').reverse().forEach((d, i) => { c = VD[c][VP[i % 8][+d]]; });
  return c === 0;
}
// Validates and cleans the one-time bill details. Throws a clear message for the first problem.
function billDetails(b) {
  const d = {};
  d.name = txt(b.name, 100, 'Full name', true);
  d.salutation = String(b.salutation || '').trim();
  if (SALUTATIONS.indexOf(d.salutation) < 0) fail('Choose a valid title');
  d.phone = String(b.phone || '').replace(/[\s-]/g, '').replace(/^(\+91|0)/, '');
  if (!/^[6-9][0-9]{9}$/.test(d.phone)) fail('Enter a valid 10-digit mobile number');
  d.address = txt(b.address, 300, 'Address', true);
  d.qualification = txt(b.qualification, 150, 'Qualification', true);
  d.designation = txt(b.designation, 100, 'Designation', true);
  d.organization = txt(b.organization, 150, 'Organization');
  d.uvfin = txt(b.uvfin, 20, 'UVFIN').toUpperCase().replace(/\s/g, '');
  if (d.uvfin && !/^[A-Z0-9/-]{3,20}$/.test(d.uvfin)) fail('UVFIN should contain only letters and numbers');
  d.pan = txt(b.pan, 10, 'PAN', true).toUpperCase();
  if (!/^[A-Z]{3}P[A-Z][0-9]{4}[A-Z]$/.test(d.pan)) fail('PAN looks wrong. It should be like ABCPE1234F (4th letter P for an individual).');
  d.aadhaar = String(b.aadhaar || '').replace(/[\s-]/g, '');
  if (!aadhaarOk(d.aadhaar)) fail('Aadhaar number is not valid. Please check the 12 digits.');
  d.account_no = String(b.account_no || '').replace(/\s/g, '');
  if (!/^[0-9]{9,18}$/.test(d.account_no)) fail('Account number must be 9–18 digits');
  if (b.account_no_confirm != null && String(b.account_no_confirm).replace(/\s/g, '') !== d.account_no) fail('Account numbers do not match');
  d.ifsc = txt(b.ifsc, 11, 'IFSC', true).toUpperCase();
  if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(d.ifsc)) fail('IFSC looks wrong. It should be 11 characters, like SBIN0001234');
  d.bank_name = txt(b.bank_name, 100, 'Bank name', true);
  d.tds_percent = b.tds_percent === '' || b.tds_percent == null ? '' : num(b.tds_percent, 0, 30, 'Income-tax deduction %');
  return d;
}
const REQUIRED_ON_BILL = { bank_name: 'Bank name', phone: 'Mobile', address: 'Address', qualification: 'Qualification', designation: 'Designation', pan: 'PAN', aadhaar: 'Aadhaar', account_no: 'Account number', ifsc: 'IFSC' };
function isStaff(u) { return !!u && u.kind === 'staff'; }
// Classes in date/time order until the monthly limit is reached; later classes are left out of the bill
function capToLimit(lecs) {
  const sorted = lecs.slice().sort((p, q) => (p.lecture_date + (p.start_time || '')).localeCompare(q.lecture_date + (q.start_time || '')));
  let total = 0; const kept = [], left = [];
  sorted.forEach((l) => { const a = Number(l.amount || 0); if (total + a <= MONTH_LIMIT + 0.001) { kept.push(l); total += a; } else left.push(l); });
  return { kept, left };
}
function billItem(l, amount) {
  return { lecture_date: l.lecture_date, hours: l.hours, topic: l.topic, amount: amount, code: l.code, subject_name: l.subject_name, program: l.program,
    semester: l.semester, section: l.section, session: l.session, type: l.type, start_time: l.start_time || '', end_time: l.end_time || '',
    rate: l.rate_per_hour || l.rate_per_lecture, per: l.rate_per_hour ? 'hour' : 'lecture' };
}
// Everything printed on the bill: faculty details + bill/preview fields (no password or token fields)
function billPayload(f, extra) {
  const out = Object.assign(clean(f), extra, { faculty_name: f.name });
  delete out.reset_requested; delete out.token_version; delete out.must_change; delete out.programs; delete out.created_by;
  out.items.sort((p, q) => (p.lecture_date + p.start_time).localeCompare(q.lecture_date + q.start_time));
  return out;
}
// Sample faculty data shown when the main administrator switches to the Faculty view.
// Built in memory only – nothing is written to the sheet and nobody else sees it.
function demoFaculty(D) {
const user = { id: 0, name: 'Demo Faculty', salutation: 'Dr.', email: 'demo.faculty@example.com', role: 'faculty', status: 'approved', kind: '',
phone: '9876543210', address: 'Sample address, Indore', qualification: 'Ph.D. (Computer Science)', designation: 'Visiting Faculty (sample)',
organization: '', specialization: '', experience_years: '', uvfin: 'DEMO0001', pan: 'ABCPD1234D', aadhaar: 'XXXXXXXX1234',
bank_name: 'Sample Bank', account_no: 'XXXXXXXX1234', ifsc: 'SMPL0001234', tds_percent: '' };
const ses = currentSession();
const appts = [
{ id: -1, faculty_id: 0, subject_id: -1, session: ses, status: 'accepted', section: 'A', type: 'Theory', rate_per_hour: 800, code: 'IC-501D', subject_name: 'Programming with Python', program: 'MCA', semester: '5' },
{ id: -2, faculty_id: 0, subject_id: -2, session: ses, status: 'accepted', section: 'B', type: 'Practical', rate_per_hour: 400, code: 'IC-110C', subject_name: 'PC Software Lab', program: 'MCA', semester: '1' },
].map((a) => Object.assign(a, { dept: D, faculty_name: user.name, faculty_email: user.email, faculty_uvfin: user.uvfin, letter_no: D + '/VF/' + ses + '/DEMO', created_at: now(), lectures_logged: 0 }));
const t = new Date(today() + 'T00:00:00Z');
const day = (back) => { const d = new Date(t.getTime() - back * 864e5); return d.toISOString().slice(0, 10); };
const prev = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() - 1, 1)).toISOString().slice(0, 7);
// [date, appointment, start, end, status, topic]
const plan = [[prev + '-03', 0, '10:00', '12:00', 'verified', 'Python basics'], [prev + '-05', 1, '14:00', '16:00', 'verified', 'Lab: MS Word'],
[prev + '-10', 0, '10:00', '12:00', 'verified', 'Functions'], [prev + '-12', 1, '14:00', '16:00', 'verified', 'Lab: MS Excel'],
[prev + '-17', 0, '10:00', '12:00', 'verified', 'Lists and tuples'], [prev + '-24', 0, '10:00', '11:00', 'verified', 'Revision'],
[day(9), 0, '10:00', '12:00', 'verified', 'File handling'], [day(6), 1, '14:00', '16:00', 'verified', 'Lab: PowerPoint'],
[day(2), 0, '10:00', '12:00', 'submitted', 'Exceptions']];
const lecs = plan.filter((x) => x[0] <= today()).map((x, i) => { const a = appts[x[1]], h = (toMin(x[3]) - toMin(x[2])) / 60;
a.lectures_logged++;
return { id: -(i + 1), appointment_id: a.id, lecture_date: x[0], hours: h, topic: x[5], status: x[4], remarks: '', start_time: x[2], end_time: x[3], created_at: now(),
code: a.code, subject_name: a.subject_name, program: a.program, semester: a.semester, section: a.section, session: a.session, faculty_name: user.name, faculty_id: 0,
rate_per_hour: a.rate_per_hour, rate_per_lecture: '', type: a.type, amount: h * a.rate_per_hour, billed: false, dept: D }; });
return { user, appts, lecs };
}
function demoFacultyView(path, query, D) {
const demo = demoFaculty(D), me = demo.user;
if (path === '/profile') return me;
if (path === '/my/departments') return { current: D, departments: [{ dept: D, status: 'approved', pi: false, programs: [] }] };
if (path === '/my/appointments') return demo.appts;
if (path === '/my/lectures') return demo.lecs.slice().sort(desc('lecture_date'));
if (path === '/my/bills') return [];
if (path === '/my/stats') return { profile_missing: [], active_subjects: 2, pending_offers: 0, lectures: demo.lecs.length,
hours_this_month: demo.lecs.filter((l) => l.lecture_date.slice(0, 7) === today().slice(0, 7)).reduce((x, l) => x + l.hours, 0), uvfin: me.uvfin, kind: '', paid: 0 };
if (path === '/my/bill-preview') {
const month = String(query.month || '');
if (!monthOk(month)) fail('Choose a month');
const all = demo.lecs.filter((l) => l.lecture_date.slice(0, 7) === month);
const capped = capToLimit(all.filter((l) => l.status === 'verified'));
const items = capped.kept.map((l) => billItem(l, l.amount));
return billPayload(me, { id: null, generated: false, dept: D, month, session: sessionOf(month + '-01'), status: 'preview',
total_amount: items.reduce((x, i) => x + Number(i.amount), 0), total_hours: items.reduce((x, i) => x + Number(i.hours || 0), 0),
total_lectures: items.length, items, waiting: all.filter((l) => l.status === 'submitted').length, excluded: capped.left.length, profile_missing: [] });
}
fail('Not found', 404);
}
function profileMissing(u) { if (isStaff(u)) return []; return Object.keys(REQUIRED_ON_BILL).filter((k) => !String(u[k] || '').trim()).map((k) => REQUIRED_ON_BILL[k]); }

// Records one class. Faculty entries wait for verification; entries made by the office are verified at once.
function addLecture(a, b, actor, status) {
  if (!a || !a.id) fail('Subject not found', 404);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(b.lecture_date || '')) fail('Choose the date');
  if (b.lecture_date > today()) fail('The date cannot be in the future');
  if (a.status === 'revoked' || a.status === 'declined' || a.status === 'completed') fail('This subject allocation is no longer active');
  if (a.status === 'offered') fail('Accept this subject first');
  const D0 = a.dept;
  const hours = b.start_time || b.end_time ? hoursBetween(b.start_time, b.end_time) : num(b.hours || 1, 0.5, 8, 'Hours', true);
  if (b.start_time && rows('Lectures').some((l) => {
    if (l.status === 'rejected' || l.lecture_date !== b.lecture_date || !l.start_time) return false;
    const la = byId('Appointments', l.appointment_id);
    return la && la.faculty_id === a.faculty_id && toMin(l.start_time) < toMin(b.end_time) && toMin(b.start_time) < toMin(l.end_time);
  })) fail('Another class is already recorded at this time on this date');
  if (a.max_lectures && a.lectures_logged >= a.max_lectures) fail('Class limit of ' + a.max_lectures + ' reached for this subject');
  if (rows('Bills').some((bl) => bl.faculty_id === a.faculty_id && billDept(bl) === D0 && bl.month === b.lecture_date.slice(0, 7))) fail('The bill for this month is already generated. Ask the office to delete it before adding classes.');
  const topic = txt(b.topic || b.remarks, 300, 'Topic / remarks');
  insert('Lectures', { appointment_id: a.id, lecture_date: b.lecture_date, hours, topic, status, created_at: now(),
    start_time: b.start_time || '', end_time: b.end_time || '', entered_by: actor.email, remarks: status === 'verified' ? 'entered by office' : '' });
  return { ok: true, hours };
}

// One bill per faculty member, department and month, from that month's verified, unbilled classes
function generateBill(f, month, D, actor) {
  if (isStaff(f)) fail('This is a Program Incharge / staff account. It does not claim honorarium bills.');
  if (!monthOk(month)) fail('Choose a month');
  const miss = profileMissing(f);
  if (miss.length) fail(f.name + "'s profile is incomplete (" + miss.join(', ') + '). It must be completed in My Profile before the bill is generated.');
  const dup = rows('Bills').find((bl) => bl.faculty_id === f.id && billDept(bl) === D && bl.month === month);
  if (dup) fail('A bill for this month already exists (Bill No. ' + dup.id + '). Delete it first if you need to generate it again.');
  const billed = rows('BillItems').map((i) => i.lecture_id);
  const all = rows('Lectures').map(lectureView).filter((l) => l.faculty_id === f.id && l.dept === D && String(l.lecture_date).slice(0, 7) === month && billed.indexOf(l.id) < 0);
  const capped = capToLimit(all.filter((l) => l.status === 'verified'));
  const lecs = capped.kept, excluded = capped.left.length;
  const waiting = all.filter((l) => l.status === 'submitted').length;
  if (!lecs.length && excluded) fail('Each verified class in this month would take the total above the Rs ' + MONTH_LIMIT + ' monthly limit.');
  if (!lecs.length) fail(waiting ? waiting + ' class(es) in this month are waiting for verification by the office. Verify them first.' : 'No classes recorded for this month');
  const total = Math.round(lecs.reduce((t, l) => t + Number(l.amount), 0) * 100) / 100;
  const hours = lecs.reduce((t, l) => t + Number(l.hours || 0), 0);
  const bill = insert('Bills', { faculty_id: f.id, period_from: month + '-01', period_to: lastDay(month), total_lectures: lecs.length, total_amount: total,
    status: 'generated', created_at: now(), dept: D, month, session: sessionOf(month + '-01'), total_hours: hours, generated_by: actor.email });
  const sh = sheet('BillItems');
  const values = lecs.map((l) => [bill.id, l.id, l.amount]);
  sh.getRange(sh.getLastRow() + 1, 1, values.length, 3).setNumberFormat('@').setValues(values.map((r) => r.map(String)));
  delete CACHE.BillItems;
  audit(actor, 'bill_generated', '#' + bill.id + ' ' + f.email + ' ' + month + ' ₹' + total);
  return { ok: true, id: bill.id, total_lectures: lecs.length, total_hours: hours, total_amount: total, waiting, excluded, over_limit: total > MONTH_LIMIT };
}

function route(method, path, b, query, token, dept, asRole) {
  const m = (re) => path.match(re);
  let x;
  const validDept = DEPTS.indexOf(dept) >= 0;

  // ---- public ----
  if (method === 'POST' && path === '/auth/register') {
    if (!validDept) fail('Select your department on the first page');
    const name = txt(b.name, 100, 'Name', true);
    const email = txt(b.email, 120, 'E-mail', true).toLowerCase();
    if (!EMAIL_RE.test(email)) fail('Enter a valid e-mail');
    requireStrong(b.password, email);
    if (limitHit('reg:' + email, 5, 3600)) fail('Too many attempts. Try again later.', 429);
    if (rows('Users').some((u) => u.email === email)) fail('You already have an account. Sign in under ' + dept + ' with it – a request to teach in ' + dept + ' will be sent to its administrator.');
    const staff = b.kind === 'staff';
    let det;
    if (staff) { // Program Incharge / staff: no PAN, Aadhaar or bank details
      det = { name: txt(b.name, 100, 'Full name', true), kind: 'staff',
        designation: txt(b.designation, 100, 'Designation', true), organization: txt(b.organization, 150, 'Organization') };
      det.phone = String(b.phone || '').replace(/[\s-]/g, '').replace(/^(\+91|0)/, '');
      if (!/^[6-9][0-9]{9}$/.test(det.phone)) fail('Enter a valid 10-digit mobile number');
    } else det = billDetails(b);
    if (b.declaration !== 'on' && b.declaration !== true) fail('Please confirm that your details are correct');
    if (!staff && rows('Users').some((u) => u.pan === det.pan)) fail('This PAN is already registered. Sign in with your existing account.');
    if (!staff && rows('Users').some((u) => u.aadhaar === det.aadhaar)) fail('This Aadhaar number is already registered. Sign in with your existing account.');
    const salt = Utilities.getUuid();
    const nu = insert('Users', Object.assign(det, { name, email, password_hash: hashPw(b.password, salt), salt, role: 'faculty', status: 'approved',
      reset_requested: 'FALSE', created_at: now(), updated_at: now(), dept, must_change: 'FALSE', token_version: 0 }));
    insert('Memberships', { user_id: nu.id, dept, status: 'pending', created_at: now() });
    return { ok: true, message: 'Registration submitted. You can sign in after the ' + dept + ' administrator approves your account.' };
  }
  if (method === 'POST' && path === '/auth/login') {
    const email = String(b.email || '').toLowerCase().trim();
    if (tooManyAttempts(email)) fail('Too many wrong attempts. Try again after 15 minutes.', 429);
    const u = rows('Users').find((r) => r.email === email);
    if (!u || !checkPw(u, b.password || '')) { recordFail(email); Utilities.sleep(500); fail('Invalid e-mail or password', 401); }
    clearFails(email);
    if (!validDept) fail('Select your department on the first page');
    if (u.role !== 'admin' && u.role !== 'faculty' && u.role !== 'pi') fail('This account has no valid role. Contact the main administrator.', 403);
    if (u.status === 'rejected') fail('This account is disabled. Contact the office.', 403);
    if ((u.role === 'admin' || u.role === 'pi') && !isSuper(u)) {
      if (!u.dept || DEPTS.indexOf(u.dept) < 0 || u.dept !== dept) fail(WRONG_DEPT, 403, { wrong_dept: true });
    }
    if (u.role === 'admin' && u.status !== 'approved') fail('This account is not active. Contact the main administrator.', 403);
    if (u.role === 'pi' && u.status !== 'approved') fail('This Program Incharge account is disabled. Contact the ' + dept + ' administrator.', 403);
    if (u.role === 'faculty') {
      const existing = membership(u.id, dept);
      if (!existing && !b.request_join) fail(WRONG_DEPT, 403, { wrong_dept: true, can_request: true });
      const st = requestJoin(u, dept);
      if (st === 'requested') fail('Your request to teach in ' + dept + ' has been sent to its administrator. You can sign in here after approval.', 403, { request_sent: true });
      if (st === 'pending') fail('Your request to teach in ' + dept + ' is awaiting the ' + dept + ' administrator\'s approval.', 403);
      if (st === 'rejected') fail('Your request to teach in ' + dept + ' was not approved. Contact the ' + dept + ' office.', 403);
      if (existing && existing.active === 'FALSE') fail('Your account in ' + dept + ' is disabled. Contact the ' + dept + ' office.', 403);
    }
    if (u.role === 'admin' || u.role === 'pi' || piAccess(u, dept)) audit(u, 'login', dept);
    return { token: makeToken(u), user: withPi(u, dept) };
  }
  if (method === 'POST' && path === '/auth/forgot') {
    const GENERIC = { ok: true, message: 'If this e-mail is registered, a password-reset link has been sent to it (valid for ' + RESET_MINUTES + ' minutes). Check your inbox and spam folder. If it does not arrive, contact your department administrator.' };
    const fe = String(b.email || '').toLowerCase().trim().slice(0, 120);
    if (!EMAIL_RE.test(fe) || limitHit('forgot:' + fe, 3, 3600)) return GENERIC;
    const u = rows('Users').find((r) => r.email === fe && r.status !== 'rejected');
    if (!u) return GENERIC;
    try {
      sendResetEmail(u);
    } catch (e) {
      console.error('reset e-mail failed', e);
      update('Users', u, { reset_requested: 'TRUE' }); // fallback: admin resets it by hand
    }
    return GENERIC;
  }
  if (method === 'POST' && path === '/auth/reset') {
    const tok = String(b.token || '');
    if (!/^[A-Za-z0-9]{40,80}$/.test(tok)) fail('This reset link is invalid. Request a new one.');
    if (limitHit('resetTry:' + tok.slice(0, 12), 10, 3600)) fail('Too many attempts. Request a new link.', 429);
    const h = sha256(tok);
    const pr = rows('PasswordResets').find((r) => safeEqual(r.token_hash, h));
    if (!pr || pr.used === 'TRUE' || new Date(pr.expires).getTime() < Date.now()) fail('This reset link has expired or was already used. Request a new one.');
    const u = byId('Users', pr.user_id);
    if (!u || u.status === 'rejected') fail('This reset link is invalid. Request a new one.');
    requireStrong(b.password, u.email);
    setPassword(u, b.password, false);
    rows('PasswordResets').filter((r) => r.user_id === u.id && r.used !== 'TRUE').forEach((r) => update('PasswordResets', r, { used: 'TRUE' }));
    CacheService.getScriptCache().remove('fail:' + u.email);
    audit(u, 'password_reset_by_email', '');
    return { ok: true, message: 'Your password has been changed. You can now sign in with the new password.' };
  }

  // ---- any signed-in user ----
  const me = currentUser(token);
  const sup = isSuper(me);
  let D;
  if (sup) D = validDept ? dept : '';
  else if (me.role === 'admin' || me.role === 'pi') {
    if (!me.dept || me.dept !== dept) fail(WRONG_DEPT, 403, { wrong_dept: true });
    D = me.dept;
  } else {
    D = validDept ? dept : '';
    const free = ['/me', '/me/password', '/my/departments', '/my/join', '/profile'].indexOf(path) >= 0;
    const mb = D && membership(me.id, D);
    if (!free && !(mb && mb.status === 'approved')) fail('You are not approved to teach in ' + (D || 'this department') + ' yet.', 403);
    if (!free && mb.active === 'FALSE') fail('Your account in ' + D + ' is disabled. Contact the ' + D + ' office.', 403);
  }
  if (me.must_change === 'TRUE' && path !== '/me' && path !== '/me/password') fail('Please change your temporary password first.', 428);
  if (!D) fail('Select a department first');
  const inD = (v) => v === D;
  // The main administrator can switch role to see the Faculty or Program Incharge interface
  const viewAs = sup ? (asRole === 'faculty' || asRole === 'pi' ? asRole : '') : '';
  if (path === '/me') return withPi(me, D);
  if (method === 'POST' && path === '/me/password') {
    if (!checkPw(me, b.current || '')) fail('Current password is wrong');
    requireStrong(b.next, me.email);
    if (b.next === b.current) fail('New password must be different from the current one');
    setPassword(me, b.next, false);
    audit(me, 'password_changed', '');
    const fresh = byId('Users', me.id);
    return { ok: true, token: makeToken(fresh), user: withPi(fresh, D) };
  }
  if ((x = m(/^\/bills\/(\d+)$/)) && method === 'GET') {
    const bill = byId('Bills', x[1]);
    if (!bill) fail('Bill not found', 404);
    const f = byId('Users', bill.faculty_id);
    const office = me.role === 'admin' || !!piAccess(me, D); // department admin or Program Incharge
    if (!office && bill.faculty_id !== me.id) fail('Not allowed', 403);
    if (office && bill.faculty_id !== me.id && !inD(billDept(bill))) fail('Not allowed', 403);
    const items = rows('BillItems').filter((i) => i.bill_id === bill.id).map((i) => billItem(lectureView(byId('Lectures', i.lecture_id)), i.amount));
    return billPayload(f, Object.assign(clean(bill), { dept: billDept(bill), items }));
  }
  if ((x = m(/^\/appointments\/(\d+)$/)) && method === 'GET') {
    const a = byId('Appointments', x[1]);
    if (!a) fail('Not found', 404);
    const av = apptView(a);
    const pa = piAccess(me, D);
    const asPi = pa && inD(av.dept) && inScope({ role: 'pi', programs: pa.programs.join(', ') }, av.program);
    if (me.role === 'faculty' && a.faculty_id !== me.id && !asPi) fail('Not allowed', 403);
    if (me.role === 'pi' && !asPi) fail('Not allowed', 403);
    if (me.role === 'admin' && !inD(av.dept)) fail('Not allowed', 403);
    return clean(av);
  }

  // ---- faculty ----
  if (path.startsWith('/my/') || path === '/profile') {
    if (me.role !== 'faculty' && viewAs !== 'faculty') fail('Not allowed', 403);
    if (viewAs === 'faculty' && method !== 'GET') fail('You are viewing the Faculty interface as the main administrator. Switch back to Admin to make changes.', 403);
    if (viewAs === 'faculty') return demoFacultyView(path, query, D); // sample data, read only
    const myAppts = () => rows('Appointments').filter((a) => a.faculty_id === me.id && apptView(a).dept === D);
    if (path === '/my/departments') return { current: D, departments: memberships(me.id) };
    if (path === '/my/join' && method === 'POST') {
      const jd = String(b.dept || '').toUpperCase();
      if (DEPTS.indexOf(jd) < 0) fail('Choose a department');
      const st = requestJoin(me, jd);
      return { ok: true, status: st === 'requested' ? 'pending' : st };
    }
    if (path === '/profile' && method === 'GET') return clean(me);
    if (path === '/profile' && method === 'PUT') {
      const patch = Object.assign(billDetails(b), { updated_at: now(), specialization: txt(b.specialization, 150, 'Specialization') });
      patch.experience_years = b.experience_years === '' || b.experience_years == null ? '' : num(b.experience_years, 0, 70, 'Experience');
      if (rows('Users').some((u) => u.id !== me.id && u.pan === patch.pan)) fail('This PAN is registered to another account');
      if (rows('Users').some((u) => u.id !== me.id && u.aadhaar === patch.aadhaar)) fail('This Aadhaar number is registered to another account');
      const changed = ['pan', 'aadhaar', 'account_no', 'ifsc'].filter((k) => String(me[k] || '') !== String(patch[k]));
      update('Users', me, patch);
      if (changed.length) audit(me, 'bank_details_changed', changed.join(', '));
      return { ok: true };
    }
    if (path === '/my/stats') {
      const ap = myAppts(), ids = ap.map((a) => a.id);
      return {
        profile_missing: profileMissing(me),
        active_subjects: ap.filter((a) => a.status === 'accepted').length,
        pending_offers: ap.filter((a) => a.status === 'offered').length,
        lectures: rows('Lectures').filter((l) => ids.includes(l.appointment_id)).length,
        hours_this_month: rows('Lectures').filter((l) => ids.includes(l.appointment_id) && String(l.lecture_date).slice(0, 7) === today().slice(0, 7) && l.status !== 'rejected').reduce((t, l) => t + Number(l.hours || 0), 0),
        uvfin: me.uvfin || '', kind: me.kind || '',
        paid: rows('Bills').filter((bl) => bl.faculty_id === me.id && billDept(bl) === D && bl.status === 'paid').reduce((s, bl) => s + bl.total_amount, 0),
      };
    }
    if (path === '/my/appointments') return myAppts().map(apptView).sort(desc('created_at')).map(clean);
    if ((x = m(/^\/my\/appointments\/(\d+)\/respond$/))) {
      const a = byId('Appointments', x[1]);
      if (!a || a.faculty_id !== me.id || a.status !== 'offered' || apptView(a).dept !== D) fail('Appointment not found or already answered', 404);
      update('Appointments', a, { status: b.accept ? 'accepted' : 'declined' });
      return { ok: true };
    }
    if (path === '/my/lectures' && method === 'GET') {
      const ids = myAppts().map((a) => a.id);
      return rows('Lectures').filter((l) => ids.includes(l.appointment_id)).map(lectureView).sort(desc('lecture_date')).map(clean);
    }
    if (path === '/my/lectures' && method === 'POST') {
      const a0 = byId('Appointments', b.appointment_id);
      if (!a0 || a0.faculty_id !== me.id) fail('Subject not found', 404);
      return addLecture(apptView(a0), b, me, 'submitted');
    }
    if ((x = m(/^\/my\/lectures\/(\d+)$/)) && method === 'DELETE') {
      const l = byId('Lectures', x[1]);
      const a = l && byId('Appointments', l.appointment_id);
      if (!l || !a || a.faculty_id !== me.id || l.status !== 'submitted') fail('Only lectures that are not yet verified can be removed');
      removeRows('Lectures', (r) => r.id === l.id);
      return { ok: true };
    }
    // Bill preview for any month: the generated bill if there is one, else the verified classes (up to the monthly limit)
    if (path === '/my/bill-preview' && method === 'GET') {
      if (isStaff(me)) fail('This is a Program Incharge / staff account. It does not claim honorarium bills.');
      const month = String(query.month || '');
      if (!monthOk(month)) fail('Choose a month');
      const bill = rows('Bills').find((bl) => bl.faculty_id === me.id && billDept(bl) === D && bl.month === month);
      const billedIds = rows('BillItems').map((i) => i.lecture_id);
      const all = rows('Lectures').map(lectureView).filter((l) => l.faculty_id === me.id && l.dept === D && String(l.lecture_date).slice(0, 7) === month);
      const waiting = all.filter((l) => l.status === 'submitted' && billedIds.indexOf(l.id) < 0).length;
      if (bill) {
        const items = rows('BillItems').filter((i) => i.bill_id === bill.id).map((i) => billItem(lectureView(byId('Lectures', i.lecture_id)), i.amount));
        return billPayload(me, Object.assign(clean(bill), { dept: D, items, generated: true, waiting, excluded: 0, profile_missing: profileMissing(me) }));
      }
      const capped = capToLimit(all.filter((l) => l.status === 'verified' && billedIds.indexOf(l.id) < 0));
      const items = capped.kept.map((l) => billItem(l, l.amount));
      return billPayload(me, { id: null, generated: false, dept: D, month, session: sessionOf(month + '-01'), status: 'preview',
        total_amount: Math.round(items.reduce((t, i) => t + Number(i.amount), 0) * 100) / 100, total_hours: items.reduce((t, i) => t + Number(i.hours || 0), 0),
        total_lectures: items.length, items, waiting, excluded: capped.left.length, profile_missing: profileMissing(me) });
    }
    if (path === '/my/bills' && method === 'GET') return rows('Bills').filter((bl) => bl.faculty_id === me.id && billDept(bl) === D).sort(desc('created_at')).map(clean);
    if (path === '/my/bills' && method === 'POST') return generateBill(me, String(b.month || ''), D, me);
  }

  // ---- admin ----
  if (path.startsWith('/admin/')) {
    const piA = viewAs === 'pi' ? { programs: [] } : me.role === 'admin' ? null : piAccess(me, D);
    if (me.role !== 'admin' && !piA) fail('Not allowed', 403);
    const isPI = !!piA;
    // who the programme scope applies to: a Program Incharge acts with their own programmes
    const scope = isPI ? { role: 'pi', programs: piA.programs.join(', ') } : me;
    // A Program Incharge has the same pages as the department admin (as in the original system):
    // Faculty Management, Subject Allocation (own programmes), Attendance Records, Bill Generation, Monthly Summary.
    // Not: department admins, Program Incharge roles, the subject catalogue, editing faculty details or resetting passwords.
    if (isPI && (/^\/admin\/(admins|pis)(\/|$)/.test(path) || (/^\/admin\/subjects/.test(path) && method !== 'GET') ||
      /^\/admin\/faculty\/\d+\/(reset-password|profile)$/.test(path)))
      fail('Only the department administrator can do this.', 403);
    // faculty of this department = users with a membership row for D (status comes from the membership)
    const faculty = () => rows('Memberships').filter((mb) => inD(mb.dept)).map((mb) => {
      const u = byId('Users', mb.user_id);
      return u && u.role === 'faculty' ? Object.assign({}, u, { status: mb.status, _mb: mb, joined_at: mb.created_at,
        other_depts: memberships(u.id).filter((x) => x.dept !== D && x.status === 'approved').map((x) => x.dept).join(', ') }) : null;
    }).filter(Boolean);
    const deptFac = (id) => { const f = faculty().find((u) => u.id === Number(id)); if (!f) fail('Not found', 404); return f; };
    const deptAppts = () => rows('Appointments').map(apptView).filter((a) => inD(a.dept));
    const deptLecs = () => rows('Lectures').map(lectureView).filter((l) => inD(l.dept));
    const deptBills = () => rows('Bills').filter((bl) => inD(billDept(bl)));
    const deptSubjects = () => rows('Subjects').filter((sb) => inD(sb.dept));

    // super admin: manage department admins
    if (path === '/admin/admins') {
      if (!sup) fail('Only the main administrator can manage admins', 403);
      if (method === 'GET') return rows('Users').filter((u) => u.role === 'admin').map((u) => pub(u));
      if (method === 'POST') {
        const name = txt(b.name, 100, 'Name', true), email = txt(b.email, 120, 'E-mail', true).toLowerCase();
        const ad = String(b.dept || '').toUpperCase();
        if (DEPTS.indexOf(ad) < 0) fail('Choose a department');
        if (!EMAIL_RE.test(email)) fail('Enter a valid e-mail');
        if (rows('Users').some((u) => u.email === email)) fail('An account with this e-mail already exists');
        const temp = tempPassword(), salt = Utilities.getUuid();
        insert('Users', { name, email, password_hash: hashPw(temp, salt), salt, role: 'admin', status: 'approved', reset_requested: 'FALSE',
          created_at: now(), dept: ad, must_change: 'TRUE', token_version: 0 });
        audit(me, 'admin_created', email + ' → ' + ad);
        return { ok: true, temporary_password: temp };
      }
    }
    if ((x = m(/^\/admin\/admins\/(\d+)\/reset-password$/))) {
      if (!sup) fail('Only the main administrator can manage admins', 403);
      const u = byId('Users', x[1]);
      if (!u || u.role !== 'admin' || isSuper(u)) fail('Not found', 404);
      const temp = tempPassword();
      setPassword(u, temp, true);
      audit(me, 'admin_password_reset', u.email);
      return { ok: true, temporary_password: temp };
    }

    if ((x = m(/^\/admin\/admins\/(\d+)$/)) && method === 'DELETE') {
      if (!sup) fail('Only the main administrator can manage admins', 403);
      const u = byId('Users', x[1]);
      if (!u || u.role !== 'admin') fail('Not found', 404);
      if (isSuper(u)) fail('The main administrator cannot be deleted');
      deleteUser(u);
      audit(me, 'admin_deleted', u.email + ' (' + u.dept + ')');
      return { ok: true };
    }

    // department admin (or super admin with a department chosen): give / remove the Program Incharge role.
    // A Program Incharge registers like any user; once approved in this department the admin gives the role here.
    if (path === '/admin/pis' || /^\/admin\/pis\/\d+/.test(path)) {
      if (me.role !== 'admin') fail('Not allowed', 403);
      const deptProgs = () => [...new Set(deptSubjects().map((s2) => s2.program).filter(Boolean))];
      const cleanProgs = (v) => {
        const list = (Array.isArray(v) ? v : progList(v)).map((x) => String(x).trim()).filter(Boolean);
        const known = deptProgs();
        list.forEach((p) => { if (!known.some((k) => k.toLowerCase() === p.toLowerCase())) fail('Unknown programme "' + p + '". Add its subjects in Subject List first.'); });
        return list.map((p) => known.find((k) => k.toLowerCase() === p.toLowerCase())).join(', ');
      };
      const allotted = (email) => rows('Appointments').map(apptView).filter((a) => inD(a.dept) && a.updated_by === email && a.status !== 'revoked').length;
      if (path === '/admin/pis' && method === 'GET') {
        const pis = rows('Memberships').filter((mb) => inD(mb.dept) && mb.pi === 'TRUE').map((mb) => {
          const u = byId('Users', mb.user_id) || {};
          return { id: u.id, name: u.name, email: u.email, uvfin: u.uvfin || '', programs: progList(mb.pi_programs), active: mb.status === 'approved' && mb.active !== 'FALSE',
            given_by: mb.pi_by || '', given_at: mb.pi_at || '', allocations: allotted(u.email), legacy: false };
        }).concat(rows('Users').filter((u) => u.role === 'pi' && u.dept === D).map((u) => ({ id: u.id, name: u.name, email: u.email, uvfin: '', programs: progList(u.programs),
          active: u.status === 'approved', given_by: u.created_by || '', given_at: u.created_at, allocations: allotted(u.email), legacy: true })));
        return { pis, programs: deptProgs().sort() };
      }
      if ((x = m(/^\/admin\/pis\/(\d+)$/)) && method === 'PATCH') {
        const u = byId('Users', x[1]);
        if (u && u.role === 'pi' && u.dept === D) { // older separate PI login: enable / disable / programmes only
          const patch = {};
          if (b.programs !== undefined) patch.programs = cleanProgs(b.programs);
          if (b.active !== undefined || b.pi === false) {
            const on = b.pi === false ? false : (b.active === true || b.active === 'true');
            patch.status = on ? 'approved' : 'rejected';
            if (!on) patch.token_version = (u.token_version || 0) + 1;
          }
          update('Users', u, patch);
          audit(me, 'pi_updated', u.email + ' ' + JSON.stringify(patch).slice(0, 200));
          return { ok: true };
        }
        if (!u || u.role !== 'faculty') fail('Not found', 404);
        const mb = membership(u.id, D);
        if (!mb) fail('This user is not registered in ' + D + '. They must register (or sign in under ' + D + ') first.', 404);
        const give = b.pi === undefined ? mb.pi === 'TRUE' : (b.pi === true || b.pi === 'true');
        if (give && mb.status !== 'approved') fail('Approve this user in ' + D + ' (Faculty Management) before giving the Program Incharge role.');
        const patch = { pi: give ? 'TRUE' : 'FALSE', pi_by: me.name + ' (' + me.email + ')', pi_at: now() };
        if (b.programs !== undefined) patch.pi_programs = cleanProgs(b.programs);
        if (!give) patch.pi_programs = '';
        update('Memberships', mb, patch);
        const progs = patch.pi_programs !== undefined ? patch.pi_programs : mb.pi_programs;
        audit(me, give ? 'pi_role_given' : 'pi_role_removed', u.email + ' in ' + D + (give ? ' [' + (progs || 'all programmes') + ']' : ''));
        return { ok: true };
      }
      // Delete a Program Incharge: the whole account, or only its place in this department if it is also used in another one
      if ((x = m(/^\/admin\/pis\/(\d+)$/)) && method === 'DELETE') {
        const u = byId('Users', x[1]);
        if (u && u.role === 'pi' && u.dept === D) { // older separate PI login
          deleteUser(u);
          audit(me, 'pi_deleted', u.email + ' in ' + D);
          return { ok: true, account_deleted: true };
        }
        const mb = u && u.role === 'faculty' && membership(u.id, D);
        if (!mb || mb.pi !== 'TRUE') fail('Not found', 404);
        const appts = rows('Appointments').filter((a) => a.faculty_id === u.id).map(apptView);
        const bills = rows('Bills').filter((bl) => bl.faculty_id === u.id);
        if (appts.some((a) => inD(a.dept)) || bills.some((bl) => inD(billDept(bl))))
          fail(u.name + ' also has subject allocations or bills as faculty in ' + D + ', so the account cannot be deleted. Use "Remove role" instead.');
        const whole = !appts.length && !bills.length && !memberships(u.id).some((o) => o.dept !== D);
        if (whole) deleteUser(u);
        else removeRows('Memberships', (r) => r.id === mb.id);
        audit(me, 'pi_deleted', u.email + ' in ' + D + (whole ? '' : ' (account kept for other departments)'));
        return { ok: true, account_deleted: whole };
      }
      if ((x = m(/^\/admin\/pis\/(\d+)\/reset-password$/)) && method === 'POST') {
        const u = byId('Users', x[1]);
        if (!u || u.role !== 'pi' || u.dept !== D) fail('Use Faculty Management to reset this user\'s password.', 404);
        const temp = tempPassword();
        setPassword(u, temp, true);
        audit(me, 'pi_password_reset', u.email);
        return { ok: true, temporary_password: temp };
      }
      fail('Not found', 404);
    }

    const isActive = (u) => u._mb.active !== 'FALSE';
    const facRow = (u) => Object.assign(clean(u), { _mb: undefined, pan: mask(u.pan), account_no: mask(u.account_no), aadhaar: mask(u.aadhaar),
      profile_missing: profileMissing(u), reset_requested: u.reset_requested === 'TRUE', active: isActive(u),
      active_by: u._mb.active_by || '', decided_by: u._mb.decided_by || '', pi: u._mb.pi === 'TRUE', pi_programs: progList(u._mb.pi_programs) });

    if (path === '/admin/stats' && isPI) {
      const ap = deptAppts().filter((a) => inScope(scope, a.program));
      return { pi: true, programs: piA.programs, session: currentSession(),
        faculty: faculty().filter((u) => u.status === 'approved' && isActive(u) && !isStaff(u)).length,
        subjects: deptSubjects().filter((s2) => inScope(scope, s2.program)).length,
        active_appointments: ap.filter((a) => a.status === 'accepted').length,
        by_me: ap.filter((a) => a.status === 'accepted' && a.updated_by === me.email).length };
    }
    if (path === '/admin/stats') {
      const mon = today().slice(0, 7);
      return {
        faculty: faculty().filter((u) => u.status === 'approved').length,
        pending_registrations: faculty().filter((u) => u.status === 'pending').length,
        reset_requests: faculty().filter((u) => u.reset_requested === 'TRUE').length,
        subjects: deptSubjects().length,
        active_appointments: deptAppts().filter((a) => a.status === 'accepted' || a.status === 'offered').length,
        lectures_to_verify: deptLecs().filter((l) => l.status === 'submitted').length,
        hours_this_month: deptLecs().filter((l) => String(l.lecture_date).slice(0, 7) === mon && l.status !== 'rejected').reduce((t, l) => t + Number(l.hours || 0), 0),
        bills_this_month: deptBills().filter((bl) => bl.month === mon).length,
        unpaid_amount: deptBills().filter((bl) => bl.status !== 'paid').reduce((t, bl) => t + bl.total_amount, 0),
        session: currentSession(),
      };
    }
    if (path === '/admin/faculty' && method === 'GET') {
      const q = String(query.q || '').toLowerCase().trim();
      const st = query.status || 'all';
      return faculty().filter((u) => (st === 'all' ? u.status !== 'rejected' : u.status === st))
        .filter((u) => !query.active || (query.active === 'active') === isActive(u))
        .filter((u) => !q || [u.name, u.email, u.uvfin, u.phone].some((v) => String(v || '').toLowerCase().indexOf(q) >= 0))
        .sort(desc('joined_at')).map(facRow);
    }
    if ((x = m(/^\/admin\/faculty\/(\d+)$/)) && method === 'GET') {
      const u = deptFac(x[1]);
      const r = facRow(u);
      r.last_login = (rows('Audit').filter((a) => a.user_id === u.id && a.action === 'login').pop() || {}).at || '';
      r.allocations = deptAppts().filter((a) => a.faculty_id === u.id && a.status !== 'revoked').map(clean);
      return r;
    }
    if ((x = m(/^\/admin\/faculty\/(\d+)\/reveal$/))) { const u = deptFac(x[1]); audit(me, 'reveal_bank_pan_aadhaar', u.email); return { pan: u.pan, account_no: u.account_no, aadhaar: u.aadhaar }; }
    if ((x = m(/^\/admin\/faculty\/(\d+)\/reset-password$/))) {
      const u = deptFac(x[1]);
      const temp = tempPassword();
      setPassword(u, temp, true);
      audit(me, 'faculty_password_reset', u.email);
      return { ok: true, temporary_password: temp };
    }
    if ((x = m(/^\/admin\/faculty\/(\d+)\/uvfin$/)) && method === 'POST') {
      const u = deptFac(x[1]);
      let v = String(b.uvfin || '').toUpperCase().replace(/\s/g, '');
      if (!v) v = suggestUvfin(u.name);
      if (!/^[A-Z0-9/-]{3,20}$/.test(v)) fail('UVFIN should be 3–20 letters or numbers');
      if (rows('Users').some((o) => o.id !== u.id && o.uvfin === v)) fail('This UVFIN is already given to another faculty member');
      update('Users', byId('Users', u.id), { uvfin: v, updated_at: now() });
      audit(me, 'uvfin_assigned', u.email + ' → ' + v);
      return { ok: true, uvfin: v };
    }
    if ((x = m(/^\/admin\/faculty\/(\d+)\/active$/)) && method === 'PATCH') {
      const u = deptFac(x[1]);
      const on = b.active === true || b.active === 'true';
      update('Memberships', u._mb, { active: on ? 'TRUE' : 'FALSE', active_by: me.name + ' (' + (isPI ? 'Program Incharge' : sup ? 'Super Admin' : 'Department Admin') + ')', active_at: now() });
      audit(me, on ? 'faculty_enabled' : 'faculty_disabled', u.email + ' in ' + D);
      return { ok: true };
    }
    if ((x = m(/^\/admin\/faculty\/(\d+)\/profile$/)) && method === 'PUT') {
      const u = deptFac(x[1]);
      const full = byId('Users', u.id);
      // masked values that were not changed keep the stored value
      ['pan', 'account_no', 'aadhaar'].forEach((k) => { if (String(b[k] || '').indexOf('•') >= 0) b[k] = full[k]; });
      if (String(b.account_no_confirm || '').indexOf('•') >= 0) b.account_no_confirm = b.account_no;
      const patch = Object.assign(billDetails(b), { updated_at: now() });
      if (rows('Users').some((o) => o.id !== u.id && o.pan === patch.pan)) fail('This PAN is registered to another account');
      if (rows('Users').some((o) => o.id !== u.id && o.aadhaar === patch.aadhaar)) fail('This Aadhaar number is registered to another account');
      if (patch.uvfin && rows('Users').some((o) => o.id !== u.id && o.uvfin === patch.uvfin)) fail('This UVFIN is already given to another faculty member');
      const changed = Object.keys(patch).filter((k) => k !== 'updated_at' && String(full[k] || '') !== String(patch[k]));
      update('Users', full, patch);
      audit(me, 'faculty_profile_edited', u.email + ': ' + changed.join(', '));
      return { ok: true };
    }
    if ((x = m(/^\/admin\/faculty\/(\d+)$/)) && method === 'PATCH') {
      if (['pending', 'approved', 'rejected'].indexOf(b.status) < 0) fail('Invalid status');
      const u = deptFac(x[1]);
      update('Memberships', u._mb, { status: b.status, decided_by: me.email, decided_at: now() });
      audit(me, 'faculty_' + b.status, u.email + ' in ' + D);
      return { ok: true };
    }

    // ---- subject list (catalogue) ----
    if (path === '/admin/subjects' && method === 'GET') return deptSubjects().filter((s2) => inScope(scope, s2.program)).map(clean)
      .sort((p, q) => (p.program + ' ' + String(p.semester).padStart(3, '0') + p.code).localeCompare(q.program + ' ' + String(q.semester).padStart(3, '0') + q.code));
    const addSubject = (code, sname, program, sem) => {
      code = txt(code, 20, 'Code', true).toUpperCase(); program = txt(program, 80, 'Programme', true);
      sname = txt(sname, 150, 'Subject name', true); sem = txt(sem, 10, 'Semester');
      if (deptSubjects().some((s2) => s2.code === code && s2.program === program)) return false;
      insert('Subjects', { code, name: sname, program, semester: sem, created_at: now(), dept: D });
      return true;
    };
    if (path === '/admin/subjects' && method === 'POST') {
      if (!addSubject(b.code, b.name, b.program, b.semester)) fail('This subject code already exists for the programme');
      audit(me, 'subject_added', String(b.code) + ' ' + String(b.program));
      return { ok: true };
    }
    if (path === '/admin/subjects/bulk' && method === 'POST') {
      const lines = String(b.text || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      if (!lines.length) fail('Paste at least one line');
      if (lines.length > 500) fail('At most 500 lines at a time');
      let added = 0, skipped = 0; const errors = [];
      lines.forEach((line, i) => {
        const p = line.split(/\t|,/).map((v) => v.trim());
        if (/^code$/i.test(p[0])) return; // header row
        try { if (p.length < 3) throw new Error('needs code, name, programme, semester'); if (addSubject(p[0], p[1], p[2], p[3] || '')) added++; else skipped++; }
        catch (e) { errors.push('Line ' + (i + 1) + ': ' + e.message); }
      });
      audit(me, 'subjects_imported', added + ' added');
      return { ok: true, added, skipped, errors: errors.slice(0, 10) };
    }
    if ((x = m(/^\/admin\/subjects\/(\d+)$/)) && method === 'DELETE') {
      const sb = byId('Subjects', x[1]); if (!sb || !inD(sb.dept)) fail('Not found', 404);
      if (rows('Appointments').some((a) => a.subject_id === Number(x[1]))) fail('This subject is allocated to faculty; it cannot be deleted');
      removeRows('Subjects', (s2) => s2.id === Number(x[1]));
      return { ok: true };
    }

    // ---- subject allocation ----
    const allocFields = () => {
      const type = TYPES.indexOf(b.type) >= 0 ? b.type : fail('Choose Theory or Practical');
      const rate = num(b.rate_per_hour, 1, 10000, 'Per hour rate', true);
      const section = String(b.section || '').toUpperCase();
      if (SECTIONS.indexOf(section) < 0) fail('Invalid section');
      return { type, rate_per_hour: rate, section };
    };
    if (path === '/admin/appointments' && method === 'GET') return deptAppts().filter((a) => inScope(scope, a.program)).sort(desc('created_at')).map(clean);
    if (path === '/admin/appointments' && method === 'POST') {
      if (!b.faculty_id || (!b.subject_id && !b.new_code)) fail('Choose the faculty member and subject');
      const session = String(b.session || currentSession());
      if (!sessionOk(session)) fail('Session must look like 2026-27');
      const fx = allocFields();
      const f = deptFac(b.faculty_id);
      if (f.status !== 'approved') fail('The faculty member must be approved in ' + D + ' first');
      if (!isActive(f)) fail('This faculty member is disabled in ' + D);
      if (isStaff(f)) fail(f.name + ' registered as Program Incharge / staff (no bill details), so subjects cannot be allotted to this account.');
      if (!b.subject_id && b.new_code) { // a subject that is not in the list yet, typed in the allocation form
        const program = txt(b.program, 80, 'Programme', true);
        if (!inScope(scope, program)) fail('You can allot subjects only for your programmes (' + piA.programs.join(', ') + ').', 403);
        const code = txt(b.new_code, 20, 'Subject code', true).toUpperCase(), sem = txt(b.semester, 10, 'Semester');
        const name = txt(b.new_name, 150, 'Subject name', true);
        if (!/^[A-Z0-9][A-Z0-9 ./-]*$/.test(code)) fail('Subject code should contain only letters, numbers, - . /');
        const known = deptSubjects().find((s2) => s2.code === code && s2.program === program);
        if (known) b.subject_id = known.id;
        else {
          const ns = insert('Subjects', { code, name, program, semester: sem, created_at: now(), dept: D });
          audit(me, 'subject_added', code + ' ' + program + ' (from allocation)');
          b.subject_id = ns.id;
        }
      }
      const sb = byId('Subjects', b.subject_id);
      if (!sb || !inD(sb.dept)) fail('Subject not found');
      if (!inScope(scope, sb.program)) fail('You can allot subjects only for your programmes (' + piA.programs.join(', ') + ').', 403);
      if (rows('Appointments').some((a) => a.faculty_id === f.id && a.subject_id === sb.id && a.session === session && (a.section || '') === fx.section && a.status !== 'revoked'))
        fail('This subject is already allocated to this faculty member for the session');
      const id = nextId('Appointments');
      insert('Appointments', Object.assign({ id, faculty_id: f.id, subject_id: sb.id, session, status: 'accepted', created_at: now(), updated_by: me.email,
        letter_no: D + '/VF/' + session + '/' + ('000' + id).slice(-4) }, fx));
      audit(me, 'subject_allocated', f.email + ' ' + sb.code + ' ' + fx.type + ' @' + fx.rate_per_hour + '/hr');
      return { ok: true, id };
    }
    if ((x = m(/^\/admin\/appointments\/(\d+)$/)) && method === 'PATCH') {
      const a = byId('Appointments', x[1]); if (!a || !inD(apptView(a).dept) || !inScope(scope, apptView(a).program)) fail('Not found', 404);
      if (b.status) {
        if (['accepted', 'revoked', 'completed'].indexOf(b.status) < 0) fail('Invalid status');
        update('Appointments', a, { status: b.status, updated_by: me.email });
        audit(me, 'allocation_' + b.status, '#' + a.id);
        return { ok: true };
      }
      const fx = allocFields();
      update('Appointments', a, Object.assign(fx, { updated_by: me.email }));
      audit(me, 'allocation_edited', '#' + a.id + ' ' + fx.type + ' @' + fx.rate_per_hour + '/hr');
      return { ok: true };
    }

    // ---- attendance records ----
    if (path === '/admin/attendance' && method === 'GET') {
      const f = deptFac(query.faculty_id);
      const month = monthOk(query.month) ? query.month : '';
      const list = deptLecs().filter((l) => l.faculty_id === f.id && (!month || String(l.lecture_date).slice(0, 7) === month))
        .sort((p, q) => (p.lecture_date + (p.start_time || '')).localeCompare(q.lecture_date + (q.start_time || '')));
      const counted = list.filter((l) => l.status !== 'rejected');
      return {
        faculty: { id: f.id, name: f.name, email: f.email, uvfin: f.uvfin || '', active: isActive(f) },
        allocations: deptAppts().filter((a) => a.faculty_id === f.id && a.status === 'accepted').map(clean),
        lectures: list.map(clean),
        totals: { classes: counted.length, hours: counted.reduce((t, l) => t + Number(l.hours || 0), 0), amount: counted.reduce((t, l) => t + Number(l.amount || 0), 0) },
        bill: month ? clean(deptBills().find((bl) => bl.faculty_id === f.id && bl.month === month) || {}) : {},
      };
    }
    if (path === '/admin/attendance' && method === 'POST') {
      const a0 = byId('Appointments', b.appointment_id);
      if (!a0) fail('Choose an allocated subject');
      const a = apptView(a0);
      if (!inD(a.dept)) fail('Not found', 404);
      deptFac(a.faculty_id);
      const r = addLecture(a, b, me, 'verified');
      audit(me, 'attendance_added', a.faculty_email + ' ' + b.lecture_date + ' ' + a.code);
      return r;
    }
    if ((x = m(/^\/admin\/lectures\/(\d+)$/)) && method === 'DELETE') {
      const l = byId('Lectures', x[1]); if (!l || !inD(lectureView(l).dept)) fail('Not found', 404);
      if (rows('BillItems').some((i) => i.lecture_id === l.id)) fail('This class is on a bill. Delete the bill first.');
      removeRows('Lectures', (r) => r.id === l.id);
      audit(me, 'attendance_cleared', '#' + l.id + ' ' + l.lecture_date);
      return { ok: true };
    }
    if (path === '/admin/lectures') return deptLecs().filter((l) => !query.status || l.status === query.status)
      .sort(desc('lecture_date')).slice(0, 500).map(clean);
    if ((x = m(/^\/admin\/lectures\/(\d+)$/)) && method === 'PATCH') {
      if (['submitted', 'verified', 'rejected'].indexOf(b.status) < 0) fail('Invalid status');
      const l = byId('Lectures', x[1]); if (!l || !inD(lectureView(l).dept)) fail('Not found', 404);
      if (rows('BillItems').some((i) => i.lecture_id === l.id)) fail('This class is already on a bill');
      update('Lectures', l, { status: b.status, remarks: txt(b.remarks, 300, 'Remarks') });
      return { ok: true };
    }

    // ---- bills ----
    if (path === '/admin/bills' && method === 'GET') return deptBills().map((bl) => {
      const f = byId('Users', bl.faculty_id) || {};
      return Object.assign(clean(bl), { faculty_name: f.name, faculty_uvfin: f.uvfin || '', month: bl.month || String(bl.period_from).slice(0, 7) });
    }).sort(desc('created_at'));
    if (path === '/admin/bills' && method === 'POST') return generateBill(deptFac(b.faculty_id), String(b.month || ''), D, me);
    if ((x = m(/^\/admin\/bills\/(\d+)$/)) && method === 'PATCH') {
      if (['generated', 'approved', 'paid'].indexOf(b.status) < 0) fail('Invalid status');
      const bl = byId('Bills', x[1]); if (!bl || !inD(billDept(bl))) fail('Not found', 404);
      update('Bills', bl, { status: b.status });
      audit(me, 'bill_' + b.status, '#' + bl.id);
      return { ok: true };
    }
    if ((x = m(/^\/admin\/bills\/(\d+)$/)) && method === 'DELETE') {
      const bl = byId('Bills', x[1]);
      if (!bl || !inD(billDept(bl))) fail('Not found', 404);
      if (bl.status === 'paid') fail('A paid bill cannot be deleted');
      removeRows('BillItems', (i) => i.bill_id === bl.id);
      removeRows('Bills', (r) => r.id === bl.id);
      audit(me, 'bill_deleted', '#' + bl.id);
      return { ok: true };
    }

    // ---- monthly summary (payment sheet for accounts) ----
    if (path === '/admin/summary') {
      const month = monthOk(query.month) ? query.month : today().slice(0, 7);
      const tds = query.tds === undefined || query.tds === '' ? 10 : num(query.tds, 0, 30, 'TDS %', true);
      const list = deptBills().filter((bl) => (bl.month || String(bl.period_from).slice(0, 7)) === month).map((bl) => {
        const f = byId('Users', bl.faculty_id) || {};
        const amt = Number(bl.total_amount || 0), cut = Math.round(amt * tds) / 100;
        return { bill_id: bl.id, status: bl.status, uvfin: f.uvfin || '', name: f.name || '', aadhaar: f.aadhaar || '', pan: f.pan || '',
          bank_name: f.bank_name || '', account_no: f.account_no || '', ifsc: f.ifsc || '',
          hours: Number(bl.total_hours || 0) || rows('BillItems').filter((i) => i.bill_id === bl.id).reduce((t, i) => t + Number((byId('Lectures', i.lecture_id) || {}).hours || 0), 0),
          amount: amt, tds: cut, net: Math.round((amt - cut) * 100) / 100 };
      }).sort((p, q) => p.name.localeCompare(q.name));
      audit(me, 'summary_viewed', month);
      const programs = [...new Set(deptSubjects().map((s2) => s2.program).filter(Boolean))].sort();
      return { month, tds, rows: list, programs, session: sessionOf(month + '-01') };
    }
  }
  fail('Not found', 404);
}
