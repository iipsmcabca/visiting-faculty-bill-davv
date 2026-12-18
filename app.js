// ===== Config: departments (add more here; also add the code to DEPTS in Code.gs) =====
const DEPTS = {
  IIPS: { name: 'International Institute of Professional Studies', address: 'Takshashila Campus, Khandwa Road, Indore (M.P.)', phone: '91-731-2461888', email: 'admin@iips.edu.in' },
  IMS: { name: 'Institute of Management Studies', address: 'Takshashila Campus, Khandwa Road, Indore (M.P.)', phone: '', email: '' },
  SATHM: { name: 'School of Aviation, Tourism and Hospitality Management', address: 'Devi Ahilya Vishwavidyalaya, Indore (M.P.)', phone: '', email: '' },
  SOE: { name: 'School of Economics', address: 'Takshashila Campus, Khandwa Road, Indore (M.P.)', phone: '', email: '' },
};
const TAGLINE = 'A streamlined digital ecosystem for administrative management, appointment coordination, and academic collaboration with visiting faculty members.';
let DEPT = localStorage.getItem('vfms_dept');
if (!DEPTS[DEPT]) DEPT = null;
const CONFIG = { tagline: TAGLINE };
function applyDept() {
  const d = DEPTS[DEPT] || {};
  CONFIG.appTitle = DEPT ? `Unified Visiting Faculty Management, ${DEPT}, DAVV` : 'Unified Visiting Faculty Management, DAVV';
  CONFIG.institute = DEPT ? `${d.name}, DAVV` : 'Devi Ahilya Vishwavidyalaya, Indore';
  CONFIG.instituteShort = DEPT ? `${DEPT}, DAVV` : 'DAVV';
  CONFIG.address = d.address || 'Indore (M.P.)';
  CONFIG.phone = d.phone || ''; CONFIG.email = d.email || '';
  const brand = document.getElementById('brand');
  if (brand) brand.textContent = CONFIG.appTitle;
  const cm = document.getElementById('contactMenu');
  if (cm) cm.innerHTML = (CONFIG.phone ? `<a href="tel:${CONFIG.phone.replace(/\D/g, '')}">📞 ${esc(CONFIG.phone)}</a>` : '')
    + (CONFIG.email ? `<a href="mailto:${esc(CONFIG.email)}">✉️ ${esc(CONFIG.email)}</a>` : '')
    || '<a>Please contact your department office</a>';
}
function setDept(code) { DEPT = code; code ? localStorage.setItem('vfms_dept', code) : localStorage.removeItem('vfms_dept'); applyDept(); renderUserbox(); }

// ===== helpers =====
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const app = $('#app');
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (n) => '₹ ' + Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const d = (v) => (v ? new Date(/^\d{4}-\d{2}-\d{2}$/.test(v) ? v + 'T00:00:00' : v).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '');
const isoDay = (v) => (v ? String(v).slice(0, 10) : '');
const badge = (s) => `<span class="badge ${esc(s)}">${esc(s)}</span>`;
const formData = (form) => Object.fromEntries(new FormData(form).entries());
const LOGO = `<svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z"/><path d="M22 10v6"/><path d="M6 12.5V16a6 3 0 0 0 12 0v-3.5"/></svg>`;

// Session lives only in this browser tab (cleared when the browser closes); never stores the password.
localStorage.removeItem('vfms'); // remove sessions saved by older versions
let session = null;
try { session = JSON.parse(sessionStorage.getItem('vfms') || 'null'); } catch (e) { session = null; }
const setSession = (s) => { session = s; s ? sessionStorage.setItem('vfms', JSON.stringify(s)) : sessionStorage.removeItem('vfms'); renderUserbox(); };
// Auto sign-out after 30 minutes without activity
const IDLE_MS = 30 * 60 * 1000;
let lastActive = Date.now();
['click', 'keydown', 'mousemove', 'touchstart', 'scroll'].forEach((ev) => document.addEventListener(ev, () => { lastActive = Date.now(); }, { passive: true }));
setInterval(() => {
  if (session && Date.now() - lastActive > IDLE_MS) { setSession(null); location.hash = '#/login'; toast('Signed out after 30 minutes of inactivity'); }
}, 60 * 1000);
const PW_HINT = 'At least 10 characters, with upper-case, lower-case, a number and a symbol.';
function pwProblem(pw, email) {
  if (pw.length < 10) return 'Password must be at least 10 characters';
  if (!/[a-z]/.test(pw) || !/[A-Z]/.test(pw) || !/[0-9]/.test(pw) || !/[^A-Za-z0-9]/.test(pw)) return 'Password must include upper-case, lower-case, a number and a symbol';
  const local = String(email || '').toLowerCase().split('@')[0];
  if (local.length >= 4 && pw.toLowerCase().includes(local)) return 'Password must not contain your e-mail name';
  return '';
}
const home = () => (session.user.must_change ? (session.user.role === 'admin' ? '#/a/password' : '#/f/password') : session.user.role === 'admin' ? '#/a/dashboard' : '#/f/dashboard');

function toast(msg, err = false) {
  const t = $('#toast');
  t.textContent = msg; t.className = 'toast show' + (err ? ' err' : '');
  clearTimeout(t._h); t._h = setTimeout(() => (t.className = 'toast'), 3200);
}

// Pop-up dialog: modal({ title, text, buttons: [{ label, primary, onClick }] })
function modal({ title, text, buttons, ok }) {
  closeModal();
  const wrap = document.createElement('div');
  wrap.className = 'modal-bg'; wrap.id = 'modal';
  wrap.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-labelledby="mTitle">
    <div class="modal-icon ${ok ? 'ok' : ''}">${ok ? '✓' : '!'}</div><h3 id="mTitle">${esc(title)}</h3><p>${esc(text)}</p>
    <div class="modal-actions">${buttons.map((b, i) => `<button class="btn ${b.primary ? '' : 'ghost'}" data-mb="${i}">${esc(b.label)}</button>`).join('')}</div></div>`;
  document.body.appendChild(wrap);
  buttons.forEach((b, i) => (wrap.querySelector(`[data-mb="${i}"]`).onclick = () => { closeModal(); if (b.onClick) b.onClick(); }));
  wrap.onclick = (e) => { if (e.target === wrap) closeModal(); };
  document.addEventListener('keydown', escClose);
  wrap.querySelector('.btn').focus();
}
function escClose(e) { if (e.key === 'Escape') closeModal(); }
function closeModal() { const m = document.getElementById('modal'); if (m) m.remove(); document.removeEventListener('keydown', escClose); }

async function api(path, opts = {}) {
  if (!window.API_URL || API_URL.includes('PASTE')) throw new Error('Backend not configured: set API_URL in config.js');
  const [p, qs] = path.split('?');
  const query = Object.fromEntries(new URLSearchParams(qs || ''));
  let data;
  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' }, // simple request: no CORS preflight for Apps Script
      body: JSON.stringify({ method: opts.method || 'GET', path: p, query, body: opts.body || {}, token: session ? session.token : null, dept: DEPT }),
    });
    data = await res.json();
  } catch (e) { throw new Error('Could not reach the server. Check your connection and try again.'); }
  if (data.status === 401 && session) { setSession(null); location.hash = '#/login'; }
  if (data.status === 428 && session) { session.user.must_change = true; setSession(session); location.hash = home(); }
  if (data.error) { const err = new Error(data.error); err.data = data; throw err; }
  return data;
}
const run = async (fn, okMsg) => { try { const r = await fn(); if (okMsg) toast(okMsg); return r; } catch (e) { toast(e.message, true); throw e; } };

// ===== header =====
if (session && session.user.dept) DEPT = session.user.dept; // department users are fixed to their department
applyDept();
$('#contactBtn').onclick = (e) => { e.stopPropagation(); $('#contactMenu').classList.toggle('open'); };
document.addEventListener('click', () => $('#contactMenu').classList.remove('open'));
function renderUserbox() {
  const chip = DEPT ? `<a class="dept-chip" href="#/" title="Change department">${esc(DEPT)} ⇄</a>` : '';
  $('#userbox').innerHTML = chip + (session
    ? ` <span class="muted">${esc(session.user.name)}</span> &nbsp;<button class="link-btn" id="logout">Sign out</button>` : '');
  if (session) $('#logout').onclick = () => { setSession(null); location.hash = '#/login'; };
}
renderUserbox();

// ===== public pages =====
// Department artwork for the service cards
const DEPT_ART = {
  IIPS: `<rect x="16" y="26" width="88" height="58" rx="8" fill="#fff"/><rect x="24" y="34" width="72" height="42" rx="4" fill="#fed7aa"/>
    <path d="m44 48-8 7 8 7M76 48l8 7-8 7M64 44l-8 22" fill="none" stroke="#c2410c" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>
    <rect x="8" y="86" width="104" height="10" rx="5" fill="#fff"/><rect x="50" y="86" width="20" height="4" rx="2" fill="#fdba74"/>`,
  IMS: `<rect x="20" y="14" width="80" height="92" rx="12" fill="#fff"/><rect x="32" y="66" width="12" height="26" rx="3" fill="#fdba74"/>
    <rect x="52" y="52" width="12" height="40" rx="3" fill="#fb923c"/><rect x="72" y="36" width="12" height="56" rx="3" fill="#ea580c"/>
    <path d="m30 50 18-14 14 8 24-18" fill="none" stroke="#9a3412" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><circle cx="86" cy="26" r="5" fill="#9a3412"/>`,
  SATHM: `<circle cx="60" cy="60" r="44" fill="#fff"/><path d="M60 22c-4 0-6 4-6 8v20L26 66v8l28-8v16l-8 6v6l14-4 14 4v-6l-8-6V66l28 8v-8L66 50V30c0-4-2-8-6-8z" fill="#ea580c"/>
    <circle cx="60" cy="60" r="44" fill="none" stroke="#fed7aa" stroke-width="4" stroke-dasharray="6 6"/>`,
  SOE: `<rect x="18" y="18" width="84" height="84" rx="14" fill="#fff"/><path d="M30 86V30M30 86h62" stroke="#fdba74" stroke-width="4" stroke-linecap="round"/>
    <path d="m34 76 16-18 14 10 22-28" fill="none" stroke="#ea580c" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="84" cy="36" r="14" fill="#fde68a"/><text x="84" y="42" text-anchor="middle" font-size="18" font-weight="900" fill="#9a3412" font-family="Segoe UI,Arial">₹</text>`,
};
const DEPT_INFO = {
  IIPS: ['Professional Studies (MCA, MBA, M.Tech…)', 'Visiting faculty appointments, lecture log and monthly honorarium bills for IIPS programmes.'],
  IMS: ['Management Studies (MBA)', 'Visiting faculty appointments, lecture log and monthly honorarium bills for IMS programmes.'],
  SATHM: ['Aviation, Tourism & Hospitality', 'Visiting faculty appointments, lecture log and monthly honorarium bills for SATHM programmes.'],
  SOE: ['Economics', 'Visiting faculty appointments, lecture log and monthly honorarium bills for School of Economics programmes.'],
};

function selectDept() {
  app.innerHTML = `<div class="wrap">
    <header class="hero">
      <div class="logo-wrapper"><div class="logo-mark" role="img" aria-label="Visiting Faculty Management">${LOGO.replace(/32/g, '40')}</div></div>
      <h1 class="title">Visiting Faculty Management<span>DAVV, Indore</span></h1>
      <p class="subtitle">Appointments · Lecture Log · Honorarium Bills</p>
      <a class="btn-hero" href="#depts" id="toDepts">Choose Department
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12l7 7 7-7"/></svg></a>
    </header>
    <div class="sec-head" id="depts">
      <span class="tag">Quick Access</span>
      <h2>Choose your Department</h2>
      <p>Pick your department to sign in or register as visiting faculty.</p>
      <div class="bar"></div>
    </div>
    <div class="services">${Object.entries(DEPTS).map(([code, d], i) => `
      <button class="service ${code === DEPT ? 'on' : ''}" data-dept="${code}">
        <div class="s-top"><span class="s-num">${String(i + 1).padStart(2, '0')}</span>
          <svg class="art" viewBox="0 0 120 120" aria-hidden="true">${DEPT_ART[code] || ''}</svg></div>
        <div class="s-body">
          <div class="service-title">${esc(code)}</div>
          <div class="service-subtitle">${esc(d.name)}</div>
          <div class="description">${esc((DEPT_INFO[code] || ['', ''])[1])}</div>
          <div class="go">Open Portal <span class="arrow">→</span></div>
        </div>
      </button>`).join('')}
    </div>
    <div class="notice">
      <div class="cal" aria-hidden="true"><i>DEADLINE</i><b>5<sup>th</sup></b></div>
      <div><h3>Monthly Bill Reminder</h3>
        <p>Submit your generated remuneration bill in the designated <strong>drop box on or before the 5th of every month.</strong></p></div>
    </div>
  </div>`;
  $('#toDepts').onclick = (e) => { e.preventDefault(); $('#depts').scrollIntoView({ behavior: 'smooth' }); };
  $$('[data-dept]').forEach((b) => (b.onclick = () => switchDept(b.dataset.dept)));
  // gentle 3D tilt on hover, as on the MCA portal
  if (matchMedia('(pointer: fine)').matches && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    $$('.service').forEach((s) => {
      s.addEventListener('pointermove', (e) => {
        const r = s.getBoundingClientRect();
        s.style.transform = `translateY(-10px) perspective(900px) rotateX(${((e.clientY - r.top) / r.height - .5) * -5}deg) rotateY(${((e.clientX - r.left) / r.width - .5) * 6}deg)`;
      });
      s.addEventListener('pointerleave', () => { s.style.transform = ''; });
    });
  }
}

// Faculty can teach in several departments with one account
// Navigate, and redraw even if the address is unchanged (e.g. switching department on the same page)
function go(h) { if (location.hash === h) route(); else location.hash = h; }
async function switchDept(code) {
  if (session && session.user.role === 'faculty') {
    let info;
    try { info = await api('/my/departments'); } catch (e) { return toast(e.message, true); }
    const mb = info.departments.find((x) => x.dept === code);
    if (mb && mb.status === 'approved') { setDept(code); go(home()); toast('Showing ' + code + ' subjects'); return; }
    if (mb && mb.status === 'pending') return toast('Your request to teach in ' + code + ' is awaiting approval', true);
    if (mb && mb.status === 'rejected') return toast('Your request to teach in ' + code + ' was not approved', true);
    if (!confirm('You do not teach in ' + code + ' yet. Send a request to the ' + code + ' administrator?')) return;
    await run(() => api('/my/join', { method: 'POST', body: { dept: code } }), 'Request sent to the ' + code + ' administrator');
    go(home());
    return;
  }
  if (session && session.user.role === 'admin' && !session.user.super && session.user.dept !== code) {
    if (!confirm(`You are the ${session.user.dept} administrator. Sign out and switch to ${code}?`)) return;
    setSession(null);
  }
  setDept(code);
  go(session ? home() : '#/login');
}

function landing() {
  app.innerHTML = `<section class="hero"><div class="hero-card">
    <div class="logo">${LOGO}</div>
    <h1>Welcome to ${esc(CONFIG.institute)}</h1>
    <p>${esc(CONFIG.tagline)}</p>
    <a class="btn" href="#/login">Click to Proceed →</a>
    <div style="margin-top:14px"><a href="#/" style="color:#fff;text-decoration:underline;font-size:14px">Change department</a></div>
    <div class="footer"><div>${esc(CONFIG.institute.split(',')[0])}</div><div>© ${new Date().getFullYear()} All rights reserved.</div></div>
  </div></section>`;
}

function login() {
  app.innerHTML = `<div class="auth-wrap">
    <div class="logo sm">${LOGO.replace('32', '24').replace('32', '24')}</div><h1>Welcome Back</h1>
    <div class="auth-card"><h2>Sign In to Your Account</h2><p class="sub">Department: <b>${esc(DEPT)}</b> – ${esc(DEPTS[DEPT].name)} &nbsp;<a href="#/">Change</a></p>
      <form id="f">
        <div class="field"><label>E-mail</label><input name="email" type="email" placeholder="user@gmail.com" required></div>
        <div class="field"><label>Password</label><input name="password" type="password" placeholder="••••••••" required></div>
        <button class="btn block">Sign In</button>
      </form>
      <div class="center"><a class="small-link" href="#/forgot">Forget Password ?</a></div>
      <p style="font-size:12px;font-weight:700;color:var(--blue);margin:0 0 8px">Don't Have an Account ?</p>
      <a class="btn block" href="#/register">Register Now</a>
    </div></div>`;
  $('#f').onsubmit = async (e) => {
    e.preventDefault();
    const fd = formData(e.target);
    let r;
    try { r = await api('/auth/login', { method: 'POST', body: fd }); } catch (err) {
      const dd = err.data || {};
      if (dd.wrong_dept) return wrongDeptPopup(fd, dd.can_request);
      if (dd.request_sent) return modal({ title: 'Request sent', text: err.message, ok: true, buttons: [{ label: 'OK', primary: true }] });
      return toast(err.message, true);
    }
    setSession(r);
    if (r.user.dept) setDept(r.user.dept);
    if (r.user.must_change) toast('Please set a new password before continuing');
    location.hash = home();
  };
}

function wrongDeptPopup(fd, canRequest) {
  const buttons = [
    { label: 'Change department', primary: true, onClick: () => { location.hash = '#/'; } },
    { label: 'Try again' },
  ];
  if (canRequest) buttons.push({ label: `Request to teach in ${DEPT}`, onClick: async () => {
    try { await api('/auth/login', { method: 'POST', body: Object.assign({}, fd, { request_join: true }) }); } catch (err) {
      const dd = err.data || {};
      modal({ title: dd.request_sent ? 'Request sent' : 'Could not send request', text: err.message, ok: !!dd.request_sent, buttons: [{ label: 'OK', primary: true }] });
    }
  } });
  modal({
    title: `Couldn't sign in to ${DEPT}`,
    text: `Your account could not be opened in ${DEPT}. You may have selected the wrong department, or some details may differ. Please check the department and try again.`
      + (canRequest ? ` If you also teach in ${DEPT}, you can request access.` : ''),
    buttons,
  });
}

// Page opened from the e-mailed link: #/reset/<token>
let RESET_TOKEN = null;
function resetPage(tok) {
  if (tok) { RESET_TOKEN = tok; history.replaceState(null, '', location.pathname + location.search + '#/reset'); } // hide the token from the address bar
  if (!RESET_TOKEN) {
    app.innerHTML = `<div class="auth-wrap"><div class="auth-card center"><h2>Link not valid</h2><p class="sub">Open the link from your e-mail again, or request a new one.</p><a class="btn" href="#/">Go to start</a></div></div>`;
    return;
  }
  app.innerHTML = `<div class="auth-wrap"><div class="logo sm">${LOGO}</div><h1>Set a new password</h1>
    <div class="auth-card"><form id="f">
      <div class="field"><label>New password</label><input name="password" type="password" minlength="10" maxlength="128" autocomplete="new-password" required><small class="muted">${PW_HINT}</small></div>
      <div class="field"><label>Confirm new password</label><input name="confirm" type="password" autocomplete="new-password" required></div>
      <button class="btn block">Save new password</button></form></div></div>`;
  $('#f').onsubmit = async (e) => {
    e.preventDefault();
    const fd = formData(e.target);
    if (fd.password !== fd.confirm) return toast('Passwords do not match', true);
    const why = pwProblem(fd.password, '');
    if (why) return toast(why, true);
    try {
      const r = await api('/auth/reset', { method: 'POST', body: { token: RESET_TOKEN, password: fd.password } });
      RESET_TOKEN = null;
      modal({ title: 'Password changed', text: r.message, ok: true, buttons: [{ label: 'Sign in', primary: true, onClick: () => { location.hash = DEPT ? '#/login' : '#/'; } }] });
    } catch (err) { modal({ title: 'Could not change password', text: err.message, buttons: [{ label: 'Request a new link', primary: true, onClick: () => { location.hash = DEPT ? '#/forgot' : '#/'; } }, { label: 'Close' }] }); }
  };
}

function register() {
  app.innerHTML = `<div class="auth-wrap"><h1>Visiting Faculty Registration</h1>
    <div class="auth-card wide"><h2>Create Your Account</h2><p class="sub">Department: <b>${esc(DEPT)}</b> – ${esc(DEPTS[DEPT].name)} &nbsp;<a href="#/">Change</a></p><p class="sub">Your account becomes active after the ${esc(DEPT)} administrator approves it.</p>
      <form id="f">
        <div class="grid2">
          <div class="field"><label>Full name *</label><input name="name" required></div>
          <div class="field"><label>Mobile</label><input name="phone" pattern="[0-9+ -]{10,15}"></div>
          <div class="field"><label>E-mail *</label><input name="email" type="email" required></div>
          <div class="field"><label>Password *</label><input name="password" type="password" minlength="10" maxlength="128" autocomplete="new-password" required><small class="muted">${PW_HINT}</small></div>
          <div class="field"><label>Designation</label><input name="designation" placeholder="e.g. Assistant Professor / Industry Expert"></div>
          <div class="field"><label>Organization</label><input name="organization"></div>
        </div>
        <button class="btn block">Register</button>
      </form>
      <div class="center"><a class="small-link" href="#/login">Already registered? Sign in</a></div>
    </div></div>`;
  $('#f').onsubmit = async (e) => {
    e.preventDefault();
    const fd = formData(e.target);
    const why = pwProblem(fd.password, fd.email);
    if (why) return toast(why, true);
    const r = await run(() => api('/auth/register', { method: 'POST', body: fd }));
    app.innerHTML = `<div class="auth-wrap"><div class="auth-card center"><h2>Registration submitted</h2><p class="sub">${esc(r.message)}</p><a class="btn" href="#/login">Go to Sign In</a></div></div>`;
  };
}

function forgot() {
  app.innerHTML = `<div class="auth-wrap"><div class="auth-card"><h2>Forgot Password</h2><p class="sub">Department: <b>${esc(DEPT)}</b> – ${esc(DEPTS[DEPT].name)} &nbsp;<a href="#/">Change</a></p>
    <p class="sub">Enter your registered e-mail. We will e-mail you a link to set a new password (valid for 30 minutes).</p>
    <form id="f"><div class="field"><label>E-mail</label><input name="email" type="email" required></div><button class="btn block">Send Request</button></form>
    <div class="center"><a class="small-link" href="#/login">Back to Sign In</a></div></div></div>`;
  $('#f').onsubmit = async (e) => {
    e.preventDefault();
    const r = await run(() => api('/auth/forgot', { method: 'POST', body: formData(e.target) }));
    modal({ title: 'Check your e-mail', text: r.message, ok: true, buttons: [{ label: 'Back to Sign In', primary: true, onClick: () => { location.hash = '#/login'; } }] });
  };
}

// ===== shell =====
const MENUS = {
  faculty: [['dashboard', 'Dashboard'], ['profile', 'My Profile'], ['appointments', 'Appointments'], ['lectures', 'Lecture Log'], ['bills', 'Honorarium Bills'], ['password', 'Change Password']],
  admin: [['dashboard', 'Dashboard'], ['faculty', 'Faculty'], ['subjects', 'Subjects'], ['appointments', 'Appointments'], ['lectures', 'Lecture Verification'], ['bills', 'Bills'], ['password', 'Change Password']],
};
function shell(active, inner) {
  const role = session.user.role, p = role === 'admin' ? 'a' : 'f';
  const menu = session.user.must_change ? [['password', 'Change Password']] : MENUS[role].concat(session.user.super ? [['admins', 'Department Admins']] : []);
  const label = (session.user.super ? 'Super Admin' : role === 'admin' ? 'Administrator' : 'Visiting Faculty') + ' · ' + DEPT;
  app.innerHTML = `<div class="shell"><aside class="side"><div class="role">${esc(label)}</div>
    ${menu.map(([k, l]) => `<a href="#/${p}/${k}" class="${k === active ? 'active' : ''}">${l}</a>`).join('')}
    </aside><main class="content" id="c">${inner || '<div class="empty">Loading…</div>'}</main></div>`;
  return $('#c');
}
const table = (heads, rows) => rows.length
  ? `<div class="table-wrap"><table><thead><tr>${heads.map((h) => `<th class="${h.startsWith('#') ? 'num' : ''}">${h.replace('#', '')}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`
  : '<div class="empty">Nothing here yet.</div>';

// ===== faculty pages =====
const F = {};
F.dashboard = async () => {
  const c = shell('dashboard');
  const [s, appts, info] = await Promise.all([api('/my/stats'), api('/my/appointments'), api('/my/departments')]);
  const mine = info.departments, others = Object.keys(DEPTS).filter((k) => !mine.some((x) => x.dept === k));
  c.innerHTML = `<div class="page-head"><div><h2>Welcome, ${esc(session.user.name)}</h2><p class="muted">Your teaching summary in <b>${esc(DEPT)}</b> – ${esc(DEPTS[DEPT].name)}</p></div></div>
    <div class="panel"><h3>My departments</h3><div class="dept-tabs">
      ${mine.map((x) => `<button class="dept-tab ${x.dept === DEPT ? 'on' : ''}" data-sw="${x.dept}" ${x.status !== 'approved' ? 'disabled' : ''}>
        <b>${esc(x.dept)}</b> ${x.status === 'approved' ? (x.dept === DEPT ? '<span class="muted">(viewing)</span>' : '<span class="muted">switch →</span>') : badge(x.status)}</button>`).join('')}
      ${others.length ? `<select id="joinSel"><option value="">+ Teach in another department…</option>${others.map((k) => `<option value="${k}">${k} – ${esc(DEPTS[k].name)}</option>`).join('')}</select>` : ''}
    </div></div>
    <div class="stats">
      <div class="stat"><div class="n">${s.active_subjects}</div><div class="l">Active subjects</div></div>
      <div class="stat"><div class="n">${s.pending_offers}</div><div class="l">Offers awaiting reply</div></div>
      <div class="stat"><div class="n">${s.lectures}</div><div class="l">Lectures logged</div></div>
      <div class="stat"><div class="n">${money(s.paid)}</div><div class="l">Honorarium paid</div></div>
    </div>
    <div class="panel"><h3>Recent appointments</h3>${table(['Subject', 'Programme', 'Session', 'Status'],
    appts.slice(0, 5).map((a) => `<tr><td>${esc(a.code)} – ${esc(a.subject_name)}</td><td>${esc(a.program)}</td><td>${esc(a.session)}</td><td>${badge(a.status)}</td></tr>`))}</div>`;
  $$('[data-sw]').forEach((b) => (b.onclick = () => { if (b.dataset.sw !== DEPT) switchDept(b.dataset.sw); }));
  if ($('#joinSel')) $('#joinSel').onchange = (e) => { if (e.target.value) switchDept(e.target.value); };
};

F.profile = async () => {
  const c = shell('profile');
  const p = await api('/profile');
  const fld = (n, l, t = 'text', extra = '') => `<div class="field"><label>${l}</label><input name="${n}" type="${t}" value="${esc(p[n])}" ${extra}></div>`;
  c.innerHTML = `<div class="page-head"><div><h2>My Profile</h2><p class="muted">Keep bank and PAN details correct – they are printed on your honorarium bill.</p></div></div>
    <form id="f"><div class="panel"><h3>Personal & academic</h3><div class="grid2">
      ${fld('name', 'Full name')}${fld('phone', 'Mobile')}${fld('designation', 'Designation')}${fld('organization', 'Organization')}
      ${fld('qualification', 'Highest qualification')}${fld('specialization', 'Specialization')}${fld('experience_years', 'Experience (years)', 'number', 'min="0"')}
    </div><div class="field"><label>Address</label><textarea name="address">${esc(p.address)}</textarea></div></div>
    <div class="panel"><h3>Payment details</h3><div class="grid2">
      ${fld('pan', 'PAN', 'text', 'maxlength="10" style="text-transform:uppercase"')}${fld('bank_name', 'Bank name')}
      ${fld('account_no', 'Account number')}${fld('ifsc', 'IFSC', 'text', 'maxlength="11" style="text-transform:uppercase"')}
    </div></div><button class="btn">Save Profile</button></form>`;
  $('#f').onsubmit = async (e) => {
    e.preventDefault();
    await run(() => api('/profile', { method: 'PUT', body: formData(e.target) }), 'Profile saved');
    const nm = e.target.name.value; if (nm) setSession({ ...session, user: { ...session.user, name: nm } });
  };
};

F.appointments = async () => {
  const c = shell('appointments');
  const rows = await api('/my/appointments');
  c.innerHTML = `<div class="page-head"><div><h2>Appointments</h2><p class="muted">Accept an offer to start logging lectures.</p></div></div>
    <div class="panel">${table(['Letter No.', 'Subject', 'Programme / Sem', 'Session', '#Rate / lecture', 'Lectures', 'Status', ''],
    rows.map((a) => `<tr><td>${esc(a.letter_no)}</td><td>${esc(a.code)} – ${esc(a.subject_name)}</td><td>${esc(a.program)} ${esc(a.semester || '')}</td>
      <td>${esc(a.session)}</td><td class="num">${money(a.rate_per_lecture)}</td><td>${a.lectures_logged}${a.max_lectures ? ' / ' + a.max_lectures : ''}</td><td>${badge(a.status)}</td>
      <td class="actions">${a.status === 'offered' ? `<button class="btn sm ok" data-acc="${a.id}">Accept</button><button class="btn sm ghost" data-dec="${a.id}">Decline</button>` : ''}
      <a class="btn sm ghost" href="#/letter/${a.id}">Letter</a></td></tr>`))}</div>`;
  $$('[data-acc]').forEach((b) => (b.onclick = async () => { await run(() => api(`/my/appointments/${b.dataset.acc}/respond`, { method: 'POST', body: { accept: true } }), 'Appointment accepted'); F.appointments(); }));
  $$('[data-dec]').forEach((b) => (b.onclick = async () => { if (!confirm('Decline this appointment?')) return; await run(() => api(`/my/appointments/${b.dataset.dec}/respond`, { method: 'POST', body: { accept: false } }), 'Declined'); F.appointments(); }));
};

F.lectures = async () => {
  const c = shell('lectures');
  const [appts, lecs] = await Promise.all([api('/my/appointments'), api('/my/lectures')]);
  const active = appts.filter((a) => a.status === 'accepted');
  c.innerHTML = `<div class="page-head"><div><h2>Lecture Log</h2><p class="muted">Log each lecture after you take it. The office verifies it before billing.</p></div></div>
    <div class="panel"><h3>Add a lecture</h3>${active.length ? `<form id="f"><div class="grid2">
      <div class="field"><label>Subject</label><select name="appointment_id" required>${active.map((a) => `<option value="${a.id}">${esc(a.code)} – ${esc(a.subject_name)} (${esc(a.program)}, ${esc(a.session)})</option>`).join('')}</select></div>
      <div class="field"><label>Date</label><input name="lecture_date" type="date" max="${new Date().toLocaleDateString('en-CA')}" required></div>
      <div class="field"><label>Hours</label><input name="hours" type="number" step="0.5" min="0.5" max="8" value="1"></div>
      <div class="field"><label>Topic covered</label><input name="topic" required></div>
    </div><button class="btn">Add Lecture</button></form>` : '<p class="muted">You have no accepted appointment yet.</p>'}</div>
    <div class="panel"><h3>Logged lectures</h3>${table(['Date', 'Subject', 'Topic', 'Hours', 'Status', 'Remarks', ''],
    lecs.map((l) => `<tr><td>${d(l.lecture_date)}</td><td>${esc(l.code)}</td><td>${esc(l.topic)}</td><td>${esc(l.hours)}</td>
      <td>${badge(l.billed ? 'billed' : l.status)}</td><td>${esc(l.remarks || '')}</td>
      <td>${l.status === 'submitted' ? `<button class="btn sm ghost" data-del="${l.id}">Remove</button>` : ''}</td></tr>`))}</div>`;
  if ($('#f')) $('#f').onsubmit = async (e) => { e.preventDefault(); await run(() => api('/my/lectures', { method: 'POST', body: formData(e.target) }), 'Lecture logged'); F.lectures(); };
  $$('[data-del]').forEach((b) => (b.onclick = async () => { await run(() => api('/my/lectures/' + b.dataset.del, { method: 'DELETE' }), 'Removed'); F.lectures(); }));
};

F.bills = async () => {
  const c = shell('bills');
  const rows = await api('/my/bills');
  c.innerHTML = `<div class="page-head"><div><h2>Honorarium Bills</h2></div></div><div class="panel">${table(['Bill No.', 'Period', '#Lectures', '#Amount', 'Status', ''],
    rows.map((b) => `<tr><td>${b.id}</td><td>${d(b.period_from)} – ${d(b.period_to)}</td><td class="num">${b.total_lectures}</td><td class="num">${money(b.total_amount)}</td><td>${badge(b.status)}</td><td><a class="btn sm ghost" href="#/bill/${b.id}">View / Print</a></td></tr>`))}</div>`;
};

F.password = () => {
  const c = shell('password');
  const forced = session.user.must_change;
  c.innerHTML = `<div class="page-head"><div><h2>Change Password</h2>${forced ? '<p class="muted">You signed in with a temporary password. Set your own password to continue.</p>' : ''}</div></div>
    <div class="panel" style="max-width:480px"><form id="f">
    <div class="field"><label>Current ${forced ? '(temporary) ' : ''}password</label><input name="current" type="password" autocomplete="current-password" required></div>
    <div class="field"><label>New password</label><input name="next" type="password" minlength="10" maxlength="128" autocomplete="new-password" required><small class="muted">${PW_HINT}</small></div>
    <div class="field"><label>Confirm new password</label><input name="confirm" type="password" autocomplete="new-password" required></div>
    <button class="btn">Update Password</button></form></div>`;
  $('#f').onsubmit = async (e) => {
    e.preventDefault();
    const fd = formData(e.target);
    if (fd.next !== fd.confirm) return toast('New passwords do not match', true);
    const why = pwProblem(fd.next, session.user.email);
    if (why) return toast(why, true);
    const r = await run(() => api('/me/password', { method: 'POST', body: { current: fd.current, next: fd.next } }), 'Password updated');
    setSession({ token: r.token, user: r.user }); // other sessions are signed out
    location.hash = home();
  };
};

// ===== admin pages =====
const A = {};
A.dashboard = async () => {
  const c = shell('dashboard');
  const s = await api('/admin/stats');
  const card = (n, l, href) => `<a class="stat" href="${href}" style="color:inherit"><div class="n">${n}</div><div class="l">${l}</div></a>`;
  c.innerHTML = `<div class="page-head"><div><h2>Administrator Dashboard</h2><p class="muted">${esc(CONFIG.institute)}</p></div></div>
    <div class="stats">
      ${card(s.pending_registrations, 'Registrations to approve', '#/a/faculty')}
      ${card(s.reset_requests, 'Password reset requests', '#/a/faculty')}
      ${card(s.faculty, 'Approved faculty', '#/a/faculty')}
      ${card(s.subjects, 'Subjects', '#/a/subjects')}
      ${card(s.active_appointments, 'Active appointments', '#/a/appointments')}
      ${card(s.lectures_to_verify, 'Lectures to verify', '#/a/lectures')}
      ${card(money(s.unpaid_amount), 'Bills not yet paid', '#/a/bills')}
    </div>
    <div class="panel"><h3>Workflow</h3><p class="muted" style="margin:0">Approve registration → Add subjects → Issue appointment → Faculty accepts & logs lectures → Verify lectures → Generate bill → Approve → Mark paid</p></div>`;
};

A.faculty = async (filter = 'pending') => {
  const c = shell('faculty');
  const rows = await api('/admin/faculty' + (filter === 'all' ? '' : '?status=' + filter));
  c.innerHTML = `<div class="page-head"><div><h2>Faculty</h2><p class="muted">PAN and account numbers are masked; click Show to reveal.</p></div></div>
    <div class="tabs">${['pending', 'approved', 'rejected', 'all'].map((t) => `<button data-tab="${t}" class="${t === filter ? 'on' : ''}">${t[0].toUpperCase() + t.slice(1)}</button>`).join('')}</div>
    <div class="panel">${table(['Name', 'Contact', 'Designation / Org', 'Also teaches in', 'PAN', 'Bank', 'Status', ''],
    rows.map((f) => `<tr><td><b>${esc(f.name)}</b>${f.reset_requested ? '<br><span class="badge pending">reset requested</span>' : ''}</td>
      <td>${esc(f.email)}<br><span class="muted">${esc(f.phone || '')}</span></td>
      <td>${esc(f.designation || '')}<br><span class="muted">${esc(f.organization || '')}</span></td><td>${esc(f.other_depts || '—')}</td>
      <td><span data-pan="${f.id}">${esc(f.pan)}</span>${f.pan ? `<button class="reveal" data-rev="${f.id}">Show</button>` : ''}</td>
      <td>${esc(f.bank_name || '')}<br><span class="muted" data-acct="${f.id}">${esc(f.account_no)}</span> <span class="muted">${esc(f.ifsc || '')}</span></td>
      <td>${badge(f.status)}</td>
      <td class="actions">${f.status !== 'approved' ? `<button class="btn sm ok" data-st="approved" data-id="${f.id}">Approve</button>` : ''}
        ${f.status !== 'rejected' ? `<button class="btn sm ghost" data-st="rejected" data-id="${f.id}">Reject</button>` : ''}
        <button class="btn sm ghost" data-reset="${f.id}">Reset password</button></td></tr>`))}</div>`;
  $$('[data-tab]').forEach((b) => (b.onclick = () => A.faculty(b.dataset.tab)));
  $$('[data-st]').forEach((b) => (b.onclick = async () => { await run(() => api('/admin/faculty/' + b.dataset.id, { method: 'PATCH', body: { status: b.dataset.st } }), 'Updated'); A.faculty(filter); }));
  $$('[data-rev]').forEach((b) => (b.onclick = async () => {
    const r = await run(() => api(`/admin/faculty/${b.dataset.rev}/reveal`));
    $(`[data-pan="${b.dataset.rev}"]`).textContent = r.pan || ''; $(`[data-acct="${b.dataset.rev}"]`).textContent = r.account_no || ''; b.remove();
  }));
  $$('[data-reset]').forEach((b) => (b.onclick = async () => {
    if (!confirm('Reset this faculty member\'s password?')) return;
    const r = await run(() => api(`/admin/faculty/${b.dataset.reset}/reset-password`, { method: 'POST' }));
    prompt('Temporary password – share it with the faculty member (they should change it after signing in):', r.temporary_password);
    A.faculty(filter);
  }));
};

A.subjects = async () => {
  const c = shell('subjects');
  const rows = await api('/admin/subjects');
  c.innerHTML = `<div class="page-head"><h2>Subjects</h2></div>
    <div class="panel"><h3>Add subject</h3><form id="f"><div class="grid2">
      <div class="field"><label>Code *</label><input name="code" required placeholder="IC-1201"></div>
      <div class="field"><label>Subject name *</label><input name="name" required></div>
      <div class="field"><label>Programme *</label><input name="program" required placeholder="MCA 5 Yrs" list="progs"></div>
      <div class="field"><label>Semester</label><input name="semester" placeholder="II"></div>
    </div><datalist id="progs">${[...new Set(rows.map((r) => r.program))].map((p) => `<option value="${esc(p)}">`).join('')}</datalist>
    <button class="btn">Add Subject</button></form></div>
    <div class="panel">${table(['Code', 'Subject', 'Programme', 'Semester', ''], rows.map((s) => `<tr><td>${esc(s.code)}</td><td>${esc(s.name)}</td><td>${esc(s.program)}</td><td>${esc(s.semester || '')}</td><td><button class="btn sm ghost" data-del="${s.id}">Delete</button></td></tr>`))}</div>`;
  $('#f').onsubmit = async (e) => { e.preventDefault(); await run(() => api('/admin/subjects', { method: 'POST', body: formData(e.target) }), 'Subject added'); A.subjects(); };
  $$('[data-del]').forEach((b) => (b.onclick = async () => { if (!confirm('Delete this subject?')) return; await run(() => api('/admin/subjects/' + b.dataset.del, { method: 'DELETE' }), 'Deleted'); A.subjects(); }));
};

A.appointments = async () => {
  const c = shell('appointments');
  const [rows, fac, subs] = await Promise.all([api('/admin/appointments'), api('/admin/faculty?status=approved'), api('/admin/subjects')]);
  const yr = new Date().getFullYear(), sess = new Date().getMonth() >= 6 ? `July–Dec ${yr}` : `Jan–June ${yr}`;
  c.innerHTML = `<div class="page-head"><h2>Appointments</h2></div>
    <div class="panel"><h3>Issue appointment</h3>${fac.length && subs.length ? `<form id="f"><div class="grid3">
      <div class="field"><label>Faculty *</label><select name="faculty_id" required>${fac.map((f) => `<option value="${f.id}">${esc(f.name)} (${esc(f.email)})</option>`).join('')}</select></div>
      <div class="field"><label>Subject *</label><select name="subject_id" required>${subs.map((s) => `<option value="${s.id}">${esc(s.code)} – ${esc(s.name)} (${esc(s.program)})</option>`).join('')}</select></div>
      <div class="field"><label>Session *</label><input name="session" value="${sess}" required></div>
      <div class="field"><label>Rate per lecture (₹) *</label><input name="rate_per_lecture" type="number" min="1" step="0.01" value="1500" required></div>
      <div class="field"><label>Max lectures</label><input name="max_lectures" type="number" min="1" placeholder="e.g. 40"></div>
    </div><button class="btn">Issue Appointment</button></form>` : '<p class="muted">Approve at least one faculty member and add a subject first.</p>'}</div>
    <div class="panel">${table(['Letter No.', 'Faculty', 'Subject', 'Session', '#Rate', 'Lectures', 'Status', ''],
    rows.map((a) => `<tr><td>${esc(a.letter_no)}</td><td>${esc(a.faculty_name)}</td><td>${esc(a.code)} – ${esc(a.subject_name)}<br><span class="muted">${esc(a.program)} ${esc(a.semester || '')}</span></td>
      <td>${esc(a.session)}</td><td class="num">${money(a.rate_per_lecture)}</td><td>${a.lectures_logged}${a.max_lectures ? ' / ' + a.max_lectures : ''}</td><td>${badge(a.status)}</td>
      <td class="actions"><a class="btn sm ghost" href="#/letter/${a.id}">Letter</a>${a.status === 'accepted' ? `<button class="btn sm ghost" data-done="${a.id}">Mark completed</button>` : ''}</td></tr>`))}</div>`;
  if ($('#f')) $('#f').onsubmit = async (e) => { e.preventDefault(); await run(() => api('/admin/appointments', { method: 'POST', body: formData(e.target) }), 'Appointment issued'); A.appointments(); };
  $$('[data-done]').forEach((b) => (b.onclick = async () => { await run(() => api('/admin/appointments/' + b.dataset.done, { method: 'PATCH', body: { status: 'completed' } }), 'Marked completed'); A.appointments(); }));
};

A.lectures = async (filter = 'submitted') => {
  const c = shell('lectures');
  const rows = await api('/admin/lectures' + (filter === 'all' ? '' : '?status=' + filter));
  c.innerHTML = `<div class="page-head"><h2>Lecture Verification</h2>${filter === 'submitted' && rows.length ? '<button class="btn sm ok" id="all">Verify all shown</button>' : ''}</div>
    <div class="tabs">${['submitted', 'verified', 'rejected', 'all'].map((t) => `<button data-tab="${t}" class="${t === filter ? 'on' : ''}">${t[0].toUpperCase() + t.slice(1)}</button>`).join('')}</div>
    <div class="panel">${table(['Date', 'Faculty', 'Subject', 'Topic', 'Hours', 'Status', ''],
    rows.map((l) => `<tr><td>${d(l.lecture_date)}</td><td>${esc(l.faculty_name)}</td><td>${esc(l.code)}<br><span class="muted">${esc(l.program)}</span></td><td>${esc(l.topic)}</td><td>${esc(l.hours)}</td><td>${badge(l.status)}${l.remarks ? `<br><span class="muted">${esc(l.remarks)}</span>` : ''}</td>
      <td class="actions">${l.status !== 'verified' ? `<button class="btn sm ok" data-v="${l.id}">Verify</button>` : ''}${l.status !== 'rejected' ? `<button class="btn sm ghost" data-r="${l.id}">Reject</button>` : ''}</td></tr>`))}</div>`;
  const set = (id, status, remarks) => api('/admin/lectures/' + id, { method: 'PATCH', body: { status, remarks } });
  $$('[data-tab]').forEach((b) => (b.onclick = () => A.lectures(b.dataset.tab)));
  $$('[data-v]').forEach((b) => (b.onclick = async () => { await run(() => set(b.dataset.v, 'verified'), 'Verified'); A.lectures(filter); }));
  $$('[data-r]').forEach((b) => (b.onclick = async () => { const r = prompt('Reason for rejection'); if (r === null) return; await run(() => set(b.dataset.r, 'rejected', r), 'Rejected'); A.lectures(filter); }));
  if ($('#all')) $('#all').onclick = async () => { for (const l of rows) await set(l.id, 'verified').catch(() => {}); toast('All verified'); A.lectures(filter); };
};

A.bills = async () => {
  const c = shell('bills');
  const [rows, fac] = await Promise.all([api('/admin/bills'), api('/admin/faculty?status=approved')]);
  const now = new Date(), first = new Date(now.getFullYear(), now.getMonth(), 1), last = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  const loc = (x) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
  c.innerHTML = `<div class="page-head"><div><h2>Bills</h2><p class="muted">A bill includes every verified lecture in the period that is not already on another bill.</p></div></div>
    <div class="panel"><h3>Generate bill</h3>${fac.length ? `<form id="f"><div class="grid3">
      <div class="field"><label>Faculty</label><select name="faculty_id">${fac.map((f) => `<option value="${f.id}">${esc(f.name)}</option>`).join('')}</select></div>
      <div class="field"><label>From</label><input type="date" name="period_from" value="${loc(first)}" required></div>
      <div class="field"><label>To</label><input type="date" name="period_to" value="${loc(last)}" required></div>
    </div><button class="btn">Generate Bill</button></form>` : '<p class="muted">No approved faculty yet.</p>'}</div>
    <div class="panel">${table(['Bill No.', 'Faculty', 'Period', '#Lectures', '#Amount', 'Status', ''],
    rows.map((b) => `<tr><td>${b.id}</td><td>${esc(b.faculty_name)}</td><td>${d(b.period_from)} – ${d(b.period_to)}</td><td class="num">${b.total_lectures}</td><td class="num">${money(b.total_amount)}</td><td>${badge(b.status)}</td>
      <td class="actions"><a class="btn sm ghost" href="#/bill/${b.id}">View</a>
      ${b.status === 'generated' ? `<button class="btn sm ok" data-st="approved" data-id="${b.id}">Approve</button><button class="btn sm ghost" data-cancel="${b.id}">Cancel</button>` : ''}
      ${b.status === 'approved' ? `<button class="btn sm ok" data-st="paid" data-id="${b.id}">Mark paid</button>` : ''}</td></tr>`))}</div>`;
  if ($('#f')) $('#f').onsubmit = async (e) => { e.preventDefault(); const r = await run(() => api('/admin/bills', { method: 'POST', body: formData(e.target) })); toast(`Bill generated: ${r.total_lectures} lectures, ${money(r.total_amount)}`); A.bills(); };
  $$('[data-st]').forEach((b) => (b.onclick = async () => { await run(() => api('/admin/bills/' + b.dataset.id, { method: 'PATCH', body: { status: b.dataset.st } }), 'Updated'); A.bills(); }));
  $$('[data-cancel]').forEach((b) => (b.onclick = async () => { if (!confirm('Cancel this bill? Its lectures become available for billing again.')) return; await run(() => api('/admin/bills/' + b.dataset.cancel, { method: 'DELETE' }), 'Bill cancelled'); A.bills(); }));
};

A.password = F.password;

A.admins = async () => {
  const c = shell('admins');
  if (!session.user.super) { c.innerHTML = '<div class="empty">Only the super admin can manage department admins.</div>'; return; }
  const rows = await api('/admin/admins');
  c.innerHTML = `<div class="page-head"><div><h2>Department Admins</h2><p class="muted">Each department admin sees only their own department. You (super admin) can switch department from the header.</p></div></div>
    <div class="panel"><h3>Add department admin</h3><form id="f"><div class="grid3">
      <div class="field"><label>Name *</label><input name="name" required></div>
      <div class="field"><label>E-mail *</label><input name="email" type="email" required></div>
      <div class="field"><label>Department *</label><select name="dept">${Object.entries(DEPTS).map(([k, d]) => `<option value="${k}">${k} – ${esc(d.name)}</option>`).join('')}</select></div>
    </div><button class="btn">Create Admin</button></form></div>
    <div class="panel">${table(['Name', 'E-mail', 'Department', ''], rows.map((u) => `<tr><td>${esc(u.name)}</td><td>${esc(u.email)}</td>
      <td>${u.super ? '<span class="badge completed">All (super admin)</span>' : esc(u.dept)}</td>
      <td>${u.super ? '' : `<button class="btn sm ghost" data-reset="${u.id}">Reset password</button>`}</td></tr>`))}</div>`;
  $('#f').onsubmit = async (e) => {
    e.preventDefault();
    const r = await run(() => api('/admin/admins', { method: 'POST', body: formData(e.target) }));
    prompt('Admin created. Temporary password – share it privately; they should change it after signing in:', r.temporary_password);
    A.admins();
  };
  $$('[data-reset]').forEach((b) => (b.onclick = async () => {
    if (!confirm('Reset this admin\'s password?')) return;
    const r = await run(() => api(`/admin/admins/${b.dataset.reset}/reset-password`, { method: 'POST' }));
    prompt('Temporary password – share it privately:', r.temporary_password);
  }));
};

// ===== printable documents =====
function inWords(n) {
  const a = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  const two = (x) => (x < 20 ? a[x] : b[Math.floor(x / 10)] + (x % 10 ? ' ' + a[x % 10] : ''));
  const three = (x) => (x >= 100 ? a[Math.floor(x / 100)] + ' Hundred' + (x % 100 ? ' ' + two(x % 100) : '') : two(x));
  n = Math.round(n); if (!n) return 'Zero';
  const parts = [[10000000, 'Crore'], [100000, 'Lakh'], [1000, 'Thousand']]; let out = '';
  for (const [v, w] of parts) { if (n >= v) { out += three(Math.floor(n / v)) + ' ' + w + ' '; n %= v; } }
  return (out + three(n)).trim();
}
const docShell = (back, inner) => {
  const c = shell(back);
  c.innerHTML = `<div class="page-head no-print"><button class="btn ghost sm" id="docBack">← Back</button><button class="btn sm" id="docPrint">Print</button></div><div class="doc">${inner}</div>`;
  $('#docBack').onclick = () => history.back();
  $('#docPrint').onclick = () => window.print();
};

async function billView(id) {
  const b = await api('/bills/' + id);
  const back = session.user.role === 'admin' ? 'bills' : 'bills';
  docShell(back, `<h2>${esc(CONFIG.institute)}</h2><div class="inst">${esc(CONFIG.address)}<br><b>Visiting Faculty Honorarium Bill</b></div>
    <table style="margin-bottom:16px"><tr><td><b>Bill No.</b> ${b.id}</td><td><b>Date</b> ${d(b.created_at)}</td><td><b>Status</b> ${esc(b.status)}</td></tr>
      <tr><td colspan="2"><b>Name</b> ${esc(b.faculty_name)}<br>${esc(b.designation || '')} ${b.organization ? ', ' + esc(b.organization) : ''}</td><td><b>Period</b><br>${d(b.period_from)} – ${d(b.period_to)}</td></tr>
      <tr><td><b>PAN</b> ${esc(b.pan || '—')}</td><td><b>Bank</b> ${esc(b.bank_name || '—')}<br><b>A/c</b> ${esc(b.account_no || '—')}</td><td><b>IFSC</b> ${esc(b.ifsc || '—')}</td></tr></table>
    <table><thead><tr><th>#</th><th>Date</th><th>Subject</th><th>Topic</th><th class="num">Amount</th></tr></thead><tbody>
      ${b.items.map((it, i) => `<tr><td>${i + 1}</td><td>${d(it.lecture_date)}</td><td>${esc(it.code)} – ${esc(it.subject_name)} (${esc(it.program)})</td><td>${esc(it.topic)}</td><td class="num">${money(it.amount)}</td></tr>`).join('')}
      <tr><td colspan="4"><b>Total (${b.total_lectures} lectures)</b></td><td class="num"><b>${money(b.total_amount)}</b></td></tr></tbody></table>
    <p><b>Amount in words:</b> Rupees ${inWords(b.total_amount)} Only</p>
    <p>Certified that the lectures listed above were delivered by me on the dates mentioned.</p>
    <div class="sign"><div>Signature of Faculty</div><div>Coordinator</div><div>Director</div></div>`);
}

async function letterView(id) {
  const a = await api('/appointments/' + id);
  docShell('appointments', `<h2>${esc(CONFIG.institute)}</h2><div class="inst">${esc(CONFIG.address)}</div>
    <p style="display:flex;justify-content:space-between"><span><b>No.</b> ${esc(a.letter_no)}</span><span><b>Date</b> ${d(a.created_at)}</span></p>
    <p>To,<br><b>${esc(a.faculty_name)}</b><br>${esc(a.faculty_email)}</p>
    <p><b>Subject: Appointment as Visiting Faculty – ${esc(a.session)}</b></p>
    <p>Dear ${esc(a.faculty_name)},</p>
    <p>You are hereby invited to teach as Visiting Faculty at ${esc(CONFIG.institute)} for the session <b>${esc(a.session)}</b> on the following terms:</p>
    <table><tr><td>Subject</td><td>${esc(a.code)} – ${esc(a.subject_name)}</td></tr><tr><td>Programme / Semester</td><td>${esc(a.program)} ${esc(a.semester || '')}</td></tr>
      <tr><td>Honorarium</td><td>${money(a.rate_per_lecture)} per lecture</td></tr>${a.max_lectures ? `<tr><td>Maximum lectures</td><td>${a.max_lectures}</td></tr>` : ''}</table>
    <p>The honorarium will be paid on the basis of lectures verified by the institute. This appointment is purely temporary and does not confer any right to regular appointment.</p>
    <p>Kindly convey your acceptance through the portal.</p>
    <div class="sign"><div></div><div style="text-align:center">Director<br>${esc(CONFIG.instituteShort)}</div></div>`);
}

// ===== router =====
async function route() {
  const parts = (location.hash.replace(/^#\/?/, '') || '').split('/');
  const [p0, p1] = parts;
  window.scrollTo(0, 0);
  document.body.classList.toggle('is-landing', !p0);
  document.body.classList.toggle('in-app', !!session && ['a', 'f', 'bill', 'letter'].includes(p0));
  try {
    if (p0 === 'reset') return resetPage(p1); // works even before a department is chosen
    if (!p0) return selectDept();
    if (!DEPT) { location.hash = '#/'; return; }
    if (p0 === 'home') { location.hash = '#/login'; return; }
    if (p0 === 'login') return session ? (location.hash = home()) : login();
    if (p0 === 'register') return register();
    if (p0 === 'forgot') return forgot();
    if (!session) { location.hash = '#/login'; return; }
    if (session.user.must_change && p1 !== 'password') { location.hash = home(); return; }
    if (p0 === 'bill') return await billView(p1);
    if (p0 === 'letter') return await letterView(p1);
    if (p0 === 'a' && session.user.role === 'admin' && A[p1]) return await A[p1]();
    if (p0 === 'f' && session.user.role === 'faculty' && F[p1]) return await F[p1]();
    location.hash = home();
  } catch (e) {
    const c = $('#c'); if (c) c.innerHTML = `<div class="empty">${esc(e.message)}</div>`; else toast(e.message, true);
  }
}
window.addEventListener('hashchange', route);
route();
