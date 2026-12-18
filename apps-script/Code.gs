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
const DEPTS = ['IIPS', 'IMS', 'SATHM', 'SOE']; // department codes (must match the website's list)
const SCHEMA_VERSION = '2';
const TOKEN_HOURS = 12;

const TABLES = {
  Users: ['id', 'name', 'email', 'password_hash', 'salt', 'role', 'status', 'reset_requested', 'created_at',
    'phone', 'designation', 'organization', 'qualification', 'specialization', 'experience_years', 'address',
    'pan', 'bank_name', 'account_no', 'ifsc', 'updated_at', 'dept'],
  Subjects: ['id', 'code', 'name', 'program', 'semester', 'created_at', 'dept'],
  Appointments: ['id', 'faculty_id', 'subject_id', 'session', 'rate_per_lecture', 'max_lectures', 'letter_no', 'status', 'created_at'],
  Lectures: ['id', 'appointment_id', 'lecture_date', 'hours', 'topic', 'status', 'remarks', 'created_at'],
  Bills: ['id', 'faculty_id', 'period_from', 'period_to', 'total_lectures', 'total_amount', 'status', 'created_at'],
  BillItems: ['bill_id', 'lecture_id', 'amount'],
};
const NUMERIC = ['id', 'faculty_id', 'subject_id', 'appointment_id', 'bill_id', 'lecture_id', 'rate_per_lecture', 'max_lectures',
  'hours', 'total_lectures', 'total_amount', 'amount', 'experience_years'];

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
    if (!ADMIN_PASSWORD || ADMIN_PASSWORD.length < 10) throw new Error('Set ADMIN_PASSWORD (min 10 characters) before running setup()');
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
    const sh = ss.getSheetByName(name);
    if (!sh) throw new Error('Tab "' + name + '" is missing. Run setup() in the Apps Script editor.');
    const cols = TABLES[name];
    sh.getRange(1, 1, 1, cols.length).setValues([cols]).setFontWeight('bold');
    sh.getRange(1, 1, sh.getMaxRows(), cols.length).setNumberFormat('@');
  });
  props.setProperty('SCHEMA', SCHEMA_VERSION);
}

// One-time: change the existing super admin's login e-mail to ADMIN_EMAIL (password stays the same).
// Select "updateSuperAdminEmail" in the toolbar and click Run.
function updateSuperAdminEmail() {
  CACHE = {};
  const email = ADMIN_EMAIL.toLowerCase().trim();
  const sup = rows('Users').find((u) => u.role === 'admin' && !u.dept);
  if (!sup) throw new Error('No super admin found. Run setup() first.');
  const clash = rows('Users').find((u) => u.email === email && u.id !== sup.id);
  if (clash) throw new Error(email + ' is already used by another account (id ' + clash.id + ').');
  update('Users', sup, { email });
  Logger.log('Super admin e-mail is now ' + email);
}

// ================= HTTP entry =================
function doGet() { return json({ ok: true, service: 'VFMS' }); }

function doPost(e) {
  let req;
  try { req = JSON.parse(e.postData.contents); } catch (err) { return json({ error: 'Bad request', status: 400 }); }
  const lock = LockService.getScriptLock();
  const write = req.method && req.method !== 'GET';
  try {
    if (write) lock.waitLock(20000);
    CACHE = {};
    ensureSchema();
    const out = route(req.method || 'GET', req.path || '', req.body || {}, req.query || {}, req.token, String(req.dept || '').toUpperCase());
    return json(out);
  } catch (err) {
    if (err && err.http) return json({ error: err.message, status: err.http });
    console.error(err);
    return json({ error: 'Server error: ' + (err && err.message), status: 500 });
  } finally {
    if (write) lock.releaseLock();
  }
}

function json(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function fail(msg, code) { const e = new Error(msg); e.http = code || 400; throw e; }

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
    cols.forEach((c, j) => { o[c] = NUMERIC.includes(c) ? (r[j] === '' ? null : Number(r[j])) : r[j]; });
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
function nextId(name) { return rows(name).reduce((m, r) => Math.max(m, r.id || 0), 0) + 1; }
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
  const p = Utilities.base64EncodeWebSafe(JSON.stringify({ id: u.id, exp: Date.now() + TOKEN_HOURS * 3600e3 }));
  return p + '.' + sign(p);
}
function currentUser(token, role) {
  if (!token) fail('Not signed in', 401);
  const [p, s] = String(token).split('.');
  if (!p || sign(p) !== s) fail('Session expired, sign in again', 401);
  const payload = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(p)).getDataAsString());
  if (payload.exp < Date.now()) fail('Session expired, sign in again', 401);
  const u = byId('Users', payload.id);
  if (!u || u.status !== 'approved') fail('Account not found', 401);
  if (role && u.role !== role) fail('Not allowed', 403);
  return u;
}
const pub = (u) => ({ id: u.id, name: u.name, email: u.email, role: u.role, status: u.status, dept: u.dept || '', super: u.role === 'admin' && !u.dept });
const mask = (v, keep) => { keep = keep || 4; v = v || ''; return v ? '•'.repeat(Math.max(0, v.length - keep)) + v.slice(-keep) : ''; };
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// ================= joined views =================
function apptView(a) {
  const s = byId('Subjects', a.subject_id) || {}, u = byId('Users', a.faculty_id) || {};
  a = Object.assign({}, a, { dept: s.dept || u.dept || '' });
  const logged = rows('Lectures').filter((l) => l.appointment_id === a.id && l.status !== 'rejected').length;
  return Object.assign({}, a, { code: s.code, subject_name: s.name, program: s.program, semester: s.semester,
    faculty_name: u.name, faculty_email: u.email, lectures_logged: logged });
}
function lectureView(l) {
  const a = byId('Appointments', l.appointment_id) || {}, s = byId('Subjects', a.subject_id) || {}, u = byId('Users', a.faculty_id) || {};
  const billed = rows('BillItems').some((b) => b.lecture_id === l.id);
  return Object.assign({}, l, { code: s.code, subject_name: s.name, program: s.program, faculty_name: u.name, faculty_id: a.faculty_id, rate_per_lecture: a.rate_per_lecture, billed, dept: s.dept || u.dept || '' });
}
const desc = (k) => (a, b) => String(b[k]).localeCompare(String(a[k])) || (b.id - a.id);
const clean = (o) => { const c = Object.assign({}, o); delete c._row; delete c.password_hash; delete c.salt; return c; };

// ================= router =================
const PROFILE_FIELDS = ['phone', 'designation', 'organization', 'qualification', 'specialization', 'experience_years', 'address', 'pan', 'bank_name', 'account_no', 'ifsc'];

function route(method, path, b, query, token, dept) {
  const m = (re) => path.match(re);
  let x;
  const validDept = DEPTS.indexOf(dept) >= 0;

  // ---- public ----
  if (method === 'POST' && path === '/auth/register') {
    if (!validDept) fail('Select your department on the first page');
    if (!b.name || !b.email || !b.password) fail('Name, e-mail and password are required');
    if (!EMAIL_RE.test(b.email)) fail('Enter a valid e-mail');
    if (String(b.password).length < 8) fail('Password must be at least 8 characters');
    const email = b.email.toLowerCase().trim();
    if (rows('Users').some((u) => u.email === email)) fail('An account with this e-mail already exists (it may be under another department)');
    const salt = Utilities.getUuid();
    insert('Users', { name: b.name.trim(), email, password_hash: hashPw(b.password, salt), salt, role: 'faculty', status: 'pending',
      reset_requested: 'FALSE', created_at: now(), phone: b.phone, designation: b.designation, organization: b.organization, dept });
    return { ok: true, message: 'Registration submitted. You can sign in after the administrator approves your account.' };
  }
  if (method === 'POST' && path === '/auth/login') {
    const email = String(b.email || '').toLowerCase().trim();
    if (tooManyAttempts(email)) fail('Too many wrong attempts. Try again after 15 minutes.', 429);
    const u = rows('Users').find((r) => r.email === email);
    if (!u || !checkPw(u, b.password || '')) { recordFail(email); Utilities.sleep(500); fail('Invalid e-mail or password', 401); }
    clearFails(email);
    if (!validDept) fail('Select your department on the first page');
    if (u.dept && u.dept !== dept) fail('This account belongs to ' + u.dept + '. Go back and select ' + u.dept + ' on the first page.', 403);
    if (u.status === 'pending') fail('Your registration is awaiting administrator approval', 403);
    if (u.status === 'rejected') fail('Your registration was not approved. Contact the office.', 403);
    return { token: makeToken(u), user: pub(u) };
  }
  if (method === 'POST' && path === '/auth/forgot') {
    const u = rows('Users').find((r) => r.email === String(b.email || '').toLowerCase().trim() && r.role === 'faculty' && r.dept === dept);
    if (u) update('Users', u, { reset_requested: 'TRUE' });
    return { ok: true, message: 'If this e-mail is registered, the administrator will reset your password and share it with you.' };
  }

  // ---- any signed-in user ----
  const me = currentUser(token);
  if (me.dept && me.dept !== dept) fail('This account belongs to ' + me.dept + '.', 403);
  const D = me.dept || (validDept ? dept : '');
  if (!D) fail('Select a department first');
  const inD = (v) => v === D;
  if (path === '/me') return pub(me);
  if (method === 'POST' && path === '/me/password') {
    if (!b.next || String(b.next).length < 8) fail('New password must be at least 8 characters');
    if (!checkPw(me, b.current || '')) fail('Current password is wrong');
    const salt = Utilities.getUuid();
    update('Users', me, { password_hash: hashPw(b.next, salt), salt, reset_requested: 'FALSE' });
    return { ok: true };
  }
  if ((x = m(/^\/bills\/(\d+)$/)) && method === 'GET') {
    const bill = byId('Bills', x[1]);
    if (!bill) fail('Bill not found', 404);
    const f = byId('Users', bill.faculty_id);
    if (me.role !== 'admin' && bill.faculty_id !== me.id) fail('Not allowed', 403);
    if (me.role === 'admin' && !inD(f.dept)) fail('Not allowed', 403);
    const items = rows('BillItems').filter((i) => i.bill_id === bill.id).map((i) => {
      const l = lectureView(byId('Lectures', i.lecture_id));
      return { lecture_date: l.lecture_date, hours: l.hours, topic: l.topic, amount: i.amount, code: l.code, subject_name: l.subject_name, program: l.program };
    }).sort((p, q) => p.lecture_date.localeCompare(q.lecture_date));
    return Object.assign(clean(f), clean(bill), { faculty_name: f.name, dept: f.dept, items });
  }
  if ((x = m(/^\/appointments\/(\d+)$/)) && method === 'GET') {
    const a = byId('Appointments', x[1]);
    if (!a) fail('Not found', 404);
    if (me.role !== 'admin' && a.faculty_id !== me.id) fail('Not allowed', 403);
    const av = apptView(a);
    if (me.role === 'admin' && !inD(av.dept)) fail('Not allowed', 403);
    return clean(av);
  }

  // ---- faculty ----
  if (path.startsWith('/my/') || path === '/profile') {
    if (me.role !== 'faculty') fail('Not allowed', 403);
    const myAppts = () => rows('Appointments').filter((a) => a.faculty_id === me.id);
    if (path === '/profile' && method === 'GET') return clean(me);
    if (path === '/profile' && method === 'PUT') {
      if (b.pan && !/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(String(b.pan).toUpperCase())) fail('PAN format looks wrong (e.g. ABCDE1234F)');
      if (b.ifsc && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(String(b.ifsc).toUpperCase())) fail('IFSC format looks wrong (e.g. SBIN0001234)');
      const patch = { updated_at: now() };
      PROFILE_FIELDS.forEach((f) => { let v = b[f] == null ? '' : String(b[f]).trim(); if (f === 'pan' || f === 'ifsc') v = v.toUpperCase(); patch[f] = v; });
      if (b.name) patch.name = String(b.name).trim();
      update('Users', me, patch);
      return { ok: true };
    }
    if (path === '/my/stats') {
      const ap = myAppts(), ids = ap.map((a) => a.id);
      return {
        active_subjects: ap.filter((a) => a.status === 'accepted').length,
        pending_offers: ap.filter((a) => a.status === 'offered').length,
        lectures: rows('Lectures').filter((l) => ids.includes(l.appointment_id)).length,
        paid: rows('Bills').filter((bl) => bl.faculty_id === me.id && bl.status === 'paid').reduce((s, bl) => s + bl.total_amount, 0),
      };
    }
    if (path === '/my/appointments') return myAppts().map(apptView).sort(desc('created_at')).map(clean);
    if ((x = m(/^\/my\/appointments\/(\d+)\/respond$/))) {
      const a = byId('Appointments', x[1]);
      if (!a || a.faculty_id !== me.id || a.status !== 'offered') fail('Appointment not found or already answered', 404);
      update('Appointments', a, { status: b.accept ? 'accepted' : 'declined' });
      return { ok: true };
    }
    if (path === '/my/lectures' && method === 'GET') {
      const ids = myAppts().map((a) => a.id);
      return rows('Lectures').filter((l) => ids.includes(l.appointment_id)).map(lectureView).sort(desc('lecture_date')).map(clean);
    }
    if (path === '/my/lectures' && method === 'POST') {
      if (!b.appointment_id || !b.lecture_date || !b.topic) fail('Subject, date and topic are required');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(b.lecture_date)) fail('Invalid date');
      if (b.lecture_date > today()) fail('Lecture date cannot be in the future');
      const a0 = byId('Appointments', b.appointment_id);
      if (!a0 || a0.faculty_id !== me.id) fail('Appointment not found', 404);
      const a = apptView(a0);
      if (a.status !== 'accepted') fail('You can log lectures only for accepted appointments');
      if (a.max_lectures && a.lectures_logged >= a.max_lectures) fail('Lecture limit of ' + a.max_lectures + ' reached for this subject');
      const topic = String(b.topic).trim();
      if (rows('Lectures').some((l) => l.appointment_id === a.id && l.lecture_date === b.lecture_date && l.topic === topic)) fail('This lecture is already logged');
      insert('Lectures', { appointment_id: a.id, lecture_date: b.lecture_date, hours: parseFloat(b.hours) || 1, topic, status: 'submitted', created_at: now() });
      return { ok: true };
    }
    if ((x = m(/^\/my\/lectures\/(\d+)$/)) && method === 'DELETE') {
      const l = byId('Lectures', x[1]);
      const a = l && byId('Appointments', l.appointment_id);
      if (!l || !a || a.faculty_id !== me.id || l.status !== 'submitted') fail('Only lectures that are not yet verified can be removed');
      removeRows('Lectures', (r) => r.id === l.id);
      return { ok: true };
    }
    if (path === '/my/bills') return rows('Bills').filter((bl) => bl.faculty_id === me.id).sort(desc('created_at')).map(clean);
  }

  // ---- admin ----
  if (path.startsWith('/admin/')) {
    if (me.role !== 'admin') fail('Not allowed', 403);
    const faculty = () => rows('Users').filter((u) => u.role === 'faculty' && inD(u.dept));
    const deptFac = (id) => { const u = byId('Users', id); if (!u || u.role !== 'faculty' || !inD(u.dept)) fail('Not found', 404); return u; };
    const deptAppts = () => rows('Appointments').map(apptView).filter((a) => inD(a.dept));
    const deptLecs = () => rows('Lectures').map(lectureView).filter((l) => inD(l.dept));
    const deptBills = () => rows('Bills').filter((bl) => inD((byId('Users', bl.faculty_id) || {}).dept));
    const deptSubjects = () => rows('Subjects').filter((sb) => inD(sb.dept));

    // super admin: manage department admins
    if (path === '/admin/admins') {
      if (me.dept) fail('Only the super admin can manage admins', 403);
      if (method === 'GET') return rows('Users').filter((u) => u.role === 'admin').map((u) => pub(u));
      if (method === 'POST') {
        if (!b.name || !b.email || DEPTS.indexOf(b.dept) < 0) fail('Name, e-mail and department are required');
        if (!EMAIL_RE.test(b.email)) fail('Enter a valid e-mail');
        const email = b.email.toLowerCase().trim();
        if (rows('Users').some((u) => u.email === email)) fail('An account with this e-mail already exists');
        const temp = Utilities.getUuid().replace(/-/g, '').slice(0, 10) + 'A#7', salt = Utilities.getUuid();
        insert('Users', { name: String(b.name).trim(), email, password_hash: hashPw(temp, salt), salt, role: 'admin', status: 'approved', reset_requested: 'FALSE', created_at: now(), dept: b.dept });
        return { ok: true, temporary_password: temp };
      }
    }
    if ((x = m(/^\/admin\/admins\/(\d+)\/reset-password$/))) {
      if (me.dept) fail('Only the super admin can manage admins', 403);
      const u = byId('Users', x[1]);
      if (!u || u.role !== 'admin' || !u.dept) fail('Not found', 404);
      const temp = Utilities.getUuid().replace(/-/g, '').slice(0, 10) + 'A#7', salt = Utilities.getUuid();
      update('Users', u, { password_hash: hashPw(temp, salt), salt });
      return { ok: true, temporary_password: temp };
    }

    if (path === '/admin/stats') return {
      faculty: faculty().filter((u) => u.status === 'approved').length,
      pending_registrations: faculty().filter((u) => u.status === 'pending').length,
      reset_requests: faculty().filter((u) => u.reset_requested === 'TRUE').length,
      subjects: deptSubjects().length,
      active_appointments: deptAppts().filter((a) => a.status === 'offered' || a.status === 'accepted').length,
      lectures_to_verify: deptLecs().filter((l) => l.status === 'submitted').length,
      unpaid_amount: deptBills().filter((bl) => bl.status !== 'paid').reduce((s, bl) => s + bl.total_amount, 0),
    };
    if (path === '/admin/faculty') {
      return faculty().filter((u) => !query.status || u.status === query.status).sort(desc('created_at'))
        .map((u) => Object.assign(clean(u), { pan: mask(u.pan), account_no: mask(u.account_no), reset_requested: u.reset_requested === 'TRUE' }));
    }
    if ((x = m(/^\/admin\/faculty\/(\d+)\/reveal$/))) { const u = deptFac(x[1]); return { pan: u.pan, account_no: u.account_no }; }
    if ((x = m(/^\/admin\/faculty\/(\d+)\/reset-password$/))) {
      const u = deptFac(x[1]);
      const temp = Utilities.getUuid().replace(/-/g, '').slice(0, 10) + 'A#7';
      const salt = Utilities.getUuid();
      update('Users', u, { password_hash: hashPw(temp, salt), salt, reset_requested: 'FALSE' });
      return { ok: true, temporary_password: temp };
    }
    if ((x = m(/^\/admin\/faculty\/(\d+)$/)) && method === 'PATCH') {
      if (['pending', 'approved', 'rejected'].indexOf(b.status) < 0) fail('Invalid status');
      const u = deptFac(x[1]);
      update('Users', u, { status: b.status });
      return { ok: true };
    }

    if (path === '/admin/subjects' && method === 'GET') return deptSubjects().map(clean)
      .sort((p, q) => (p.program + p.semester + p.code).localeCompare(q.program + q.semester + q.code));
    if (path === '/admin/subjects' && method === 'POST') {
      if (!b.code || !b.name || !b.program) fail('Code, name and programme are required');
      const code = String(b.code).trim().toUpperCase(), program = String(b.program).trim();
      if (deptSubjects().some((s) => s.code === code && s.program === program)) fail('This subject code already exists for the programme');
      insert('Subjects', { code, name: String(b.name).trim(), program, semester: b.semester || '', created_at: now(), dept: D });
      return { ok: true };
    }
    if ((x = m(/^\/admin\/subjects\/(\d+)$/)) && method === 'DELETE') {
      const sb = byId('Subjects', x[1]); if (!sb || !inD(sb.dept)) fail('Not found', 404);
      if (rows('Appointments').some((a) => a.subject_id === Number(x[1]))) fail('Subject has appointments; it cannot be deleted');
      removeRows('Subjects', (s) => s.id === Number(x[1]));
      return { ok: true };
    }

    if (path === '/admin/appointments' && method === 'GET') return deptAppts().sort(desc('created_at')).map(clean);
    if (path === '/admin/appointments' && method === 'POST') {
      if (!b.faculty_id || !b.subject_id || !b.session || !b.rate_per_lecture) fail('Faculty, subject, session and rate are required');
      const f = deptFac(b.faculty_id);
      if (f.status !== 'approved') fail('Faculty must be approved first');
      const sb = byId('Subjects', b.subject_id);
      if (!sb || !inD(sb.dept)) fail('Subject not found');
      const id = nextId('Appointments'), session = String(b.session).trim();
      insert('Appointments', { id, faculty_id: f.id, subject_id: Number(b.subject_id), session, rate_per_lecture: Number(b.rate_per_lecture),
        max_lectures: b.max_lectures ? Number(b.max_lectures) : '', status: 'offered', created_at: now(),
        letter_no: D + '/VF/' + session.replace(/\s+/g, '') + '/' + ('000' + id).slice(-4) });
      return { ok: true, id };
    }
    if ((x = m(/^\/admin\/appointments\/(\d+)$/)) && method === 'PATCH') {
      if (['offered', 'accepted', 'declined', 'completed'].indexOf(b.status) < 0) fail('Invalid status');
      const a = byId('Appointments', x[1]); if (!a || !inD(apptView(a).dept)) fail('Not found', 404);
      update('Appointments', a, { status: b.status });
      return { ok: true };
    }

    if (path === '/admin/lectures') return deptLecs().filter((l) => !query.status || l.status === query.status)
     .sort(desc('lecture_date')).slice(0, 500).map(clean);
    if ((x = m(/^\/admin\/lectures\/(\d+)$/)) && method === 'PATCH') {
      if (['submitted', 'verified', 'rejected'].indexOf(b.status) < 0) fail('Invalid status');
      const l = byId('Lectures', x[1]); if (!l || !inD(lectureView(l).dept)) fail('Not found', 404);
      if (rows('BillItems').some((i) => i.lecture_id === l.id)) fail('This lecture is already on a bill');
      update('Lectures', l, { status: b.status, remarks: b.remarks || '' });
      return { ok: true };
    }

    if (path === '/admin/bills' && method === 'GET') return deptBills().map((bl) => Object.assign(clean(bl), { faculty_name: (byId('Users', bl.faculty_id) || {}).name })).sort(desc('created_at'));
    if (path === '/admin/bills' && method === 'POST') {
      if (!b.faculty_id || !b.period_from || !b.period_to) fail('Faculty and period are required');
      deptFac(b.faculty_id);
      const billed = rows('BillItems').map((i) => i.lecture_id);
      const lecs = rows('Lectures').map(lectureView).filter((l) => l.faculty_id === Number(b.faculty_id) && l.status === 'verified'
        && l.lecture_date >= b.period_from && l.lecture_date <= b.period_to && billed.indexOf(l.id) < 0);
      if (!lecs.length) fail('No verified, unbilled lectures in this period');
      const total = lecs.reduce((s, l) => s + Number(l.rate_per_lecture), 0);
      const bill = insert('Bills', { faculty_id: Number(b.faculty_id), period_from: b.period_from, period_to: b.period_to,
        total_lectures: lecs.length, total_amount: total, status: 'generated', created_at: now() });
      const sh = sheet('BillItems');
      const values = lecs.map((l) => [bill.id, l.id, l.rate_per_lecture]);
      sh.getRange(sh.getLastRow() + 1, 1, values.length, 3).setNumberFormat('@').setValues(values.map((r) => r.map(String)));
      delete CACHE.BillItems;
      return { ok: true, id: bill.id, total_lectures: lecs.length, total_amount: total };
    }
    if ((x = m(/^\/admin\/bills\/(\d+)$/)) && method === 'PATCH') {
      if (['generated', 'approved', 'paid'].indexOf(b.status) < 0) fail('Invalid status');
      const bl = byId('Bills', x[1]); if (!bl || !inD((byId('Users', bl.faculty_id) || {}).dept)) fail('Not found', 404);
      update('Bills', bl, { status: b.status });
      return { ok: true };
    }
    if ((x = m(/^\/admin\/bills\/(\d+)$/)) && method === 'DELETE') {
      const bl = byId('Bills', x[1]);
      if (!bl || !inD((byId('Users', bl.faculty_id) || {}).dept)) fail('Not found', 404);
      if (bl.status !== 'generated') fail('Only bills that are not yet approved can be cancelled');
      removeRows('BillItems', (i) => i.bill_id === bl.id);
      removeRows('Bills', (r) => r.id === bl.id);
      return { ok: true };
    }
  }
  fail('Not found', 404);
}
