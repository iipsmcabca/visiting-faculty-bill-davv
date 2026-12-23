// ===== Config: departments (add more here; also add the code to DEPTS in Code.gs) =====
const DEPTS = {
  IIPS: { name: 'International Institute of Professional Studies', address: 'Takshashila Campus, Khandwa Road, Indore (M.P.)', phone: '91-731-2461888', email: 'admin@iips.edu.in' },
  SCSIT: { name: 'School of Computer Science & Information Technology', address: 'Takshashila Campus, Khandwa Road, Indore (M.P.)', phone: '', email: '' },
  SATHM: { name: 'School of Aviation, Tourism and Hospitality Management', address: 'Devi Ahilya Vishwavidyalaya, Indore (M.P.)', phone: '', email: '' },
  SOE: { name: 'School of Economics', address: 'Takshashila Campus, Khandwa Road, Indore (M.P.)', phone: '', email: '' },
};
const TAGLINE = 'A streamlined digital ecosystem for administrative management, appointment coordination, and academic collaboration with visiting faculty members.';
let DEPT = localStorage.getItem('vfms_dept');
if (DEPT === 'IMS') DEPT = 'SCSIT'; // IMS was renamed to SCSIT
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
// The main administrator can switch role to see the Admin, Faculty or Program Incharge interface
const role = () => (session && session.user.super && ['faculty', 'pi'].includes(session.user.view_as) ? session.user.view_as : session ? session.user.role : '');
const isStaff = () => !!session && (role() === 'admin' || role() === 'pi');
const isPI = () => !!session && (role() === 'pi' || (role() === 'faculty' && !!session.user.pi));
const home = () => (session.user.must_change ? (isStaff() ? '#/a/password' : '#/f/password') : isStaff() ? '#/a/dashboard' : '#/f/dashboard');

// Show / hide password: an eye button on every password box
function eyes(root) {
  $$('input[type=password]:not([data-eye])', root).forEach((inp) => {
    inp.dataset.eye = '1';
    const w = document.createElement('span'); w.className = 'pw-wrap'; inp.parentNode.insertBefore(w, inp); w.appendChild(inp);
    const b = document.createElement('button'); b.type = 'button'; b.className = 'pw-eye'; b.setAttribute('aria-label', 'Show password'); b.textContent = 'Show';
    b.onclick = () => { const show = inp.type === 'password'; inp.type = show ? 'text' : 'password'; b.textContent = show ? 'Hide' : 'Show'; b.setAttribute('aria-label', show ? 'Hide password' : 'Show password'); };
    w.appendChild(b);
  });
}
new MutationObserver(() => eyes(document)).observe(document.body, { childList: true, subtree: true });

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
      body: JSON.stringify({ method: opts.method || 'GET', path: p, query, body: opts.body || {}, token: session ? session.token : null, dept: DEPT, as: session && session.user.super ? role() : '' }),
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
if (session && session.user.dept === 'IMS') session.user.dept = 'SCSIT';
if (session && session.user.dept) DEPT = session.user.dept; // department users are fixed to their department
applyDept();
$('#contactBtn').onclick = (e) => { e.stopPropagation(); $('#contactMenu').classList.toggle('open'); };
document.addEventListener('click', () => $('#contactMenu').classList.remove('open'));
function renderUserbox() {
  const chip = DEPT ? `<a class="dept-chip" href="#/" title="Change department">${esc(DEPT)} ⇄</a>` : '';
  const sw = session && session.user.super && !session.user.must_change
    ? ` <select id="viewAs" class="view-as" title="Switch role">${[['admin', 'Admin'], ['faculty', 'Faculty'], ['pi', 'Program Incharge']].map(([v, l]) => `<option value="${v}" ${role() === v ? 'selected' : ''}>${l}</option>`).join('')}</select>` : '';
  $('#userbox').innerHTML = chip + sw + (session
    ? ` <span class="muted">${esc(session.user.name)}</span> &nbsp;<button class="link-btn" id="logout">Sign out</button>` : '');
  if (session) $('#logout').onclick = () => { setSession(null); location.hash = '#/login'; };
  if ($('#viewAs')) $('#viewAs').onchange = (e) => { setSession({ ...session, user: { ...session.user, view_as: e.target.value } }); go(home()); };
}
renderUserbox();

// ===== public pages =====
// Department artwork for the service cards
const DEPT_ART = {
  IIPS: `<rect x="16" y="26" width="88" height="58" rx="8" fill="#fff"/><rect x="24" y="34" width="72" height="42" rx="4" fill="#fed7aa"/>
    <path d="m44 48-8 7 8 7M76 48l8 7-8 7M64 44l-8 22" fill="none" stroke="#c2410c" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>
    <rect x="8" y="86" width="104" height="10" rx="5" fill="#fff"/><rect x="50" y="86" width="20" height="4" rx="2" fill="#fdba74"/>`,
  SCSIT: `<rect x="14" y="20" width="92" height="62" rx="8" fill="#fff"/><rect x="22" y="28" width="76" height="46" rx="4" fill="#fed7aa"/>
    <rect x="34" y="38" width="22" height="26" rx="3" fill="#ea580c"/><path d="M38 44h14M38 50h14M38 56h10" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/>
    <path d="M66 42h22M66 50h16M66 58h20" stroke="#c2410c" stroke-width="4" stroke-linecap="round"/>
    <path d="M48 82h24l6 14H42z" fill="#fff"/><rect x="34" y="94" width="52" height="6" rx="3" fill="#fdba74"/>`,
  SATHM: `<circle cx="60" cy="60" r="44" fill="#fff"/><path d="M60 22c-4 0-6 4-6 8v20L26 66v8l28-8v16l-8 6v6l14-4 14 4v-6l-8-6V66l28 8v-8L66 50V30c0-4-2-8-6-8z" fill="#ea580c"/>
    <circle cx="60" cy="60" r="44" fill="none" stroke="#fed7aa" stroke-width="4" stroke-dasharray="6 6"/>`,
  SOE: `<rect x="18" y="18" width="84" height="84" rx="14" fill="#fff"/><path d="M30 86V30M30 86h62" stroke="#fdba74" stroke-width="4" stroke-linecap="round"/>
    <path d="m34 76 16-18 14 10 22-28" fill="none" stroke="#ea580c" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="84" cy="36" r="14" fill="#fde68a"/><text x="84" y="42" text-anchor="middle" font-size="18" font-weight="900" fill="#9a3412" font-family="Segoe UI,Arial">₹</text>`,
};
const DEPT_INFO = {
  IIPS: ['Professional Studies (MCA, MBA, M.Tech…)', 'Visiting faculty appointments, lecture log and monthly honorarium bills for IIPS programmes.'],
  SCSIT: ['Computer Science & Information Technology', 'Visiting faculty appointments, lecture log and monthly honorarium bills for SCSIT programmes.'],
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
  if (session && role() === 'faculty' && !session.user.super) {
    let info;
    try { info = await api('/my/departments'); } catch (e) { return toast(e.message, true); }
    const mb = info.departments.find((x) => x.dept === code);
    if (mb && mb.status === 'approved') { setDept(code); setSession({ ...session, user: { ...session.user, pi: !!mb.pi, programs: mb.programs || [] } }); go(home()); toast('Showing ' + code + ' subjects'); return; }
    if (mb && mb.status === 'pending') return toast('Your request to teach in ' + code + ' is awaiting approval', true);
    if (mb && mb.status === 'rejected') return toast('Your request to teach in ' + code + ' was not approved', true);
    if (!confirm('You do not teach in ' + code + ' yet. Send a request to the ' + code + ' administrator?')) return;
    await run(() => api('/my/join', { method: 'POST', body: { dept: code } }), 'Request sent to the ' + code + ' administrator');
    go(home());
    return;
  }
  if (isStaff() && !session.user.super && session.user.dept !== code) {
    if (!confirm(`You are signed in for ${session.user.dept}. Sign out and switch to ${code}?`)) return;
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
    const fd = formData(e.target), btn = e.target.querySelector('button.btn');
    let r;
    btn.disabled = true; btn.textContent = 'Signing in…';
    try { r = await api('/auth/login', { method: 'POST', body: fd }); } catch (err) {
      btn.disabled = false; btn.textContent = 'Sign In';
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

// ===== One-time details printed on the Annexure-IV bill =====
const VD = [[0,1,2,3,4,5,6,7,8,9],[1,2,3,4,0,6,7,8,9,5],[2,3,4,0,1,7,8,9,5,6],[3,4,0,1,2,8,9,5,6,7],[4,0,1,2,3,9,5,6,7,8],[5,9,8,7,6,0,4,3,2,1],[6,5,9,8,7,1,0,4,3,2],[7,6,5,9,8,2,1,0,4,3],[8,7,6,5,9,3,2,1,0,4],[9,8,7,6,5,4,3,2,1,0]];
const VP = [[0,1,2,3,4,5,6,7,8,9],[1,5,7,6,2,8,3,0,9,4],[5,8,0,3,7,9,6,1,4,2],[8,9,1,6,0,4,3,5,2,7],[9,4,5,3,1,2,6,8,7,0],[4,2,8,6,5,7,3,9,0,1],[2,7,9,3,8,0,6,4,1,5],[7,0,4,6,9,1,3,2,5,8]];
function aadhaarOk(n) { if (!/^[2-9][0-9]{11}$/.test(n)) return false; let c = 0; n.split('').reverse().forEach((d, i) => { c = VD[c][VP[i % 8][+d]]; }); return c === 0; }
function billDetailsProblem(fd) {
  const digits = (v) => String(v || '').replace(/[\s-]/g, '');
  if (!/^[6-9][0-9]{9}$/.test(digits(fd.phone).replace(/^(\+91|0)/, ''))) return 'Enter a valid 10-digit mobile number';
  if (!/^[A-Z]{3}P[A-Z][0-9]{4}[A-Z]$/.test(String(fd.pan || '').toUpperCase())) return 'PAN looks wrong. It should be like ABCPE1234F.';
  if (!aadhaarOk(digits(fd.aadhaar))) return 'Aadhaar number is not valid. Please check the 12 digits.';
  if (!/^[0-9]{9,18}$/.test(digits(fd.account_no))) return 'Account number must be 9–18 digits';
  if (digits(fd.account_no) !== digits(fd.account_no_confirm)) return 'Account numbers do not match';
  if (!String(fd.bank_name || '').trim()) return 'Enter your bank name';
  if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(String(fd.ifsc || '').toUpperCase())) return 'IFSC looks wrong. It should be 11 characters, like SBIN0001234';
  return '';
}
const SALUTATIONS = ['', 'Dr.', 'Prof.', 'Mr.', 'Ms.', 'Mrs.', 'CA.'];
// Title + name, without doubling a title that is already part of the name ("Dr. Asha" + "Dr.")
const fullName = (p) => { const n = String(p.faculty_name || p.name || ''), t = p.salutation || '';
  return t && !n.toLowerCase().startsWith(t.toLowerCase().replace('.', '')) ? t + ' ' + n : n; };
function billDetailsForm(p = {}) {
  const v = (k) => esc(p[k] || '');
  return `
    <div class="form-sec"><span class="form-sec-no">1</span>Personal details <small>as they should appear on your bill</small></div>
    <div class="grid2">
      <div class="field"><label>Full name *</label><div class="name-row"><select name="salutation" aria-label="Title">${SALUTATIONS.map((t) => `<option value="${t}" ${t === (p.salutation || '') ? 'selected' : ''}>${t || 'Title'}</option>`).join('')}</select><input name="name" value="${v('name')}" maxlength="100" required placeholder="As on PAN card"></div></div>
      <div class="field"><label>Mobile No. *</label><input name="phone" value="${v('phone')}" inputmode="numeric" maxlength="13" required placeholder="10-digit mobile"></div>
      <div class="field"><label>Qualification *</label><input name="qualification" value="${v('qualification')}" maxlength="150" required placeholder="e.g. M.Tech, Ph.D."></div>
      <div class="field"><label>Designation *</label><input name="designation" value="${v('designation')}" maxlength="100" required placeholder="e.g. Assistant Professor / Industry Expert"></div>
      <div class="field"><label>Organization</label><input name="organization" value="${v('organization')}" maxlength="150"></div>
      <div class="field"><label>UVFIN <span class="muted">(Unified Visiting Faculty ID No., if allotted)</span></label><input name="uvfin" value="${v('uvfin')}" maxlength="20" style="text-transform:uppercase"></div>
    </div>
    <div class="field"><label>Address *</label><textarea name="address" maxlength="300" required>${v('address')}</textarea></div>
    <div class="form-sec"><span class="form-sec-no">2</span>Bank &amp; identity details <small>for payment of your honorarium</small></div>
    <div class="grid2">
      <div class="field"><label>PAN Card No. *</label><input name="pan" value="${v('pan')}" maxlength="10" required style="text-transform:uppercase" placeholder="ABCPE1234F"></div>
      <div class="field"><label>Aadhaar No. *</label><input name="aadhaar" value="${v('aadhaar')}" inputmode="numeric" maxlength="14" required placeholder="12 digits" autocomplete="off"></div>
      <div class="field"><label>Bank Name *</label><input name="bank_name" value="${v('bank_name')}" maxlength="100" required placeholder="e.g. State Bank of India" list="bankList"></div>
      <datalist id="bankList">${['State Bank of India', 'Punjab National Bank', 'Bank of Baroda', 'Canara Bank', 'Union Bank of India', 'Bank of India', 'Central Bank of India', 'Indian Bank', 'HDFC Bank', 'ICICI Bank', 'Axis Bank', 'Kotak Mahindra Bank', 'IDBI Bank', 'Yes Bank'].map((x) => `<option value="${x}">`).join('')}</datalist>
      <div class="field"><label>IFSC Code *</label><input name="ifsc" value="${v('ifsc')}" maxlength="11" required style="text-transform:uppercase" placeholder="SBIN0001234"></div>
      <div class="field"><label>Account No. *</label><input name="account_no" value="${v('account_no')}" inputmode="numeric" maxlength="18" required autocomplete="off"></div>
      <div class="field"><label>Re-enter Account No. *</label><input name="account_no_confirm" value="${v('account_no')}" inputmode="numeric" maxlength="18" required autocomplete="off"></div>
      <div class="field"><label>Income-tax deduction % <span class="muted">(for the undertaking, if any)</span></label><input name="tds_percent" value="${v('tds_percent')}" type="number" min="0" max="30" step="0.5"></div>
    </div>`;
}

function register() {
  app.innerHTML = `<div class="auth-wrap"><h1>Registration</h1>
    <div class="auth-card wide"><h2>Create Your Account</h2><p class="sub">Department: <b>${esc(DEPT)}</b> – ${esc(DEPTS[DEPT].name)} &nbsp;<a href="#/">Change</a></p><p class="sub">Your account becomes active after the ${esc(DEPT)} administrator approves it.</p>
      <form id="f">
        <div class="form-sec">I am registering as</div>
        <div class="kind-pick">
          <label class="kind-opt"><input type="radio" name="kind" value="" checked><span><b>Visiting Faculty</b><small>I teach and claim honorarium bills. Bank, PAN and Aadhaar details are needed for the bill.</small></span></label>
          <label class="kind-opt"><input type="radio" name="kind" value="staff"><span><b>Program Incharge / Staff</b><small>I only allot subjects to faculty. No bank, PAN or Aadhaar needed. The administrator gives the Program Incharge role after approval.</small></span></label>
        </div>
        <div class="form-sec"><span class="form-sec-no">0</span>Login details</div>
        <div class="grid2">
          <div class="field"><label>E-mail *</label><input name="email" type="email" maxlength="120" required></div>
          <div class="field"><label>Password *</label><input name="password" type="password" minlength="10" maxlength="128" autocomplete="new-password" required><small class="muted">${PW_HINT}</small></div>
        </div>
        <div id="facPart"><p class="sub">These details are filled <b>once</b> and printed on every bill (Annexure-IV). You can update them later in My Profile.</p>${billDetailsForm()}</div>
        <div id="staffPart" hidden>
          <div class="form-sec"><span class="form-sec-no">1</span>Your details</div>
          <div class="grid2">
            <div class="field"><label>Full name *</label><input name="name" maxlength="100" required></div>
            <div class="field"><label>Mobile No. *</label><input name="phone" inputmode="numeric" maxlength="13" required placeholder="10-digit mobile"></div>
            <div class="field"><label>Designation *</label><input name="designation" maxlength="100" required placeholder="e.g. Associate Professor"></div>
            <div class="field"><label>Department / Organization</label><input name="organization" maxlength="150" placeholder="e.g. IIPS, DAVV"></div>
          </div>
        </div>
        <label class="declare"><input type="checkbox" name="declaration" required> <span id="declTxt">I confirm that the above details are correct and belong to me. I understand they will be used for my remuneration bills and payments.</span></label>
        <button class="btn block">Register</button>
      </form>
      <div class="center"><a class="small-link" href="#/login">Already registered? Sign in</a></div>
    </div></div>`;
  const setKind = () => {
    const staff = $('#f').querySelector('input[name=kind]:checked').value === 'staff';
    $('#facPart').hidden = staff; $('#staffPart').hidden = !staff;
    // hidden fields are disabled so they are neither required nor sent
    $$('#facPart input, #facPart select, #facPart textarea').forEach((i) => { i.disabled = staff; });
    $$('#staffPart input').forEach((i) => { i.disabled = !staff; });
    $('#declTxt').textContent = staff ? 'I confirm that the above details are correct and belong to me.'
      : 'I confirm that the above details are correct and belong to me. I understand they will be used for my remuneration bills and payments.';
  };
  $$('#f input[name=kind]').forEach((r) => (r.onchange = setKind));
  setKind();
  $('#f').onsubmit = async (e) => {
    e.preventDefault();
    const fd = formData(e.target);
    const why = pwProblem(fd.password, fd.email) || (fd.kind === 'staff' ? '' : billDetailsProblem(fd));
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
  faculty: [['dashboard', 'Dashboard'], ['lectures', 'Mark Attendance'], ['history', 'Attendance History'], ['bills', 'View Bill']], // profile + password: from the name at the bottom of the menu
  admin: [['dashboard', 'Dashboard'], ['faculty', 'Faculty Management'], ['subjects', 'Subject List'], ['appointments', 'Subject Allocation'], ['attendance', 'Attendance Records'],
    ['lectures', 'Verify Attendance'], ['bills', 'Bill Generation'], ['summary', 'Monthly Summary'], ['pis', 'Program Incharges'], ['password', 'Change Password']],
  pi: [['dashboard', 'Dashboard'], ['faculty', 'Faculty Management'], ['appointments', 'Subject Allocation'], ['attendance', 'Attendance Records'], ['bills', 'Bill Generation'], ['summary', 'Monthly Summary']],
  staff: [['dashboard', 'Dashboard'], ['password', 'Change Password']],
};
const isStaffAcct = () => !!session && session.user.role === 'faculty' && session.user.kind === 'staff';
const PI_PAGES = MENUS.pi.map((m) => m[0]).concat(['password']);
const initials = (n) => String(n || '').replace(/^(dr|prof|mr|mrs|ms|ca)\.?\s+/i, '').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');
// Profile panel (opens from the name at the bottom of the menu)
async function profilePanel() {
  const u = session.user, row = (l, v) => `<div><span class="muted">${l}</span><b>${v || '—'}</b></div>`;
  const fac = role() === 'faculty' && !isStaffAcct();
  let p = { name: u.name, email: u.email };
  if (role() === 'faculty') p = await run(() => api('/profile'));
  const rl = u.super && role() === 'admin' ? 'Super Admin' : role() === 'admin' ? 'Department Admin · ' + DEPT : isPI() ? 'Program Incharge · ' + DEPT : isStaffAcct() ? 'Staff' : 'Visiting Faculty · ' + DEPT;
  const dlg = sheet('My Profile', `
    <div class="prof-top"><div class="prof-id"><span class="av big">${esc(initials(p.name))}</span><div><span class="muted">${esc(rl)}</span><h3>${esc(fullName(p))}</h3></div></div></div>
    <h4>Personal details</h4><div class="kv">${row('E-mail', esc(p.email))}${row('Mobile', esc(p.phone))}${row('Designation', esc(p.designation))}${fac ? row('Address', esc(p.address)) : row('Organization', esc(p.organization))}</div>
    ${fac ? `<h4>Academic &amp; ID</h4><div class="kv">${row('Qualification', esc(p.qualification))}${row('UVFIN', esc(p.uvfin))}${row('PAN', esc(p.pan))}${row('Aadhaar', esc(String(p.aadhaar || '').replace(/(\d{4})(?=\d)/g, '$1 ')))}</div>
    <h4>Bank</h4><div class="kv">${row('Bank', esc(p.bank_name))}${row('Account No.', esc(p.account_no))}${row('IFSC', esc(p.ifsc))}${row('TDS %', esc(p.tds_percent))}</div>` : ''}
    <div class="sheet-actions">${fac ? '<a class="btn sm" href="#/f/profile">Edit Profile</a>' : ''}<a class="btn sm ghost" href="#/${role() === 'faculty' ? 'f' : 'a'}/password">Change Password</a></div>`, true);
  $$('.sheet-actions a', dlg).forEach((a) => (a.onclick = () => closeModal()));
}
function shell(active, inner) {
  const rl = role(), p = rl === 'faculty' ? 'f' : 'a';
  let menu = session.user.must_change ? [['password', 'Change Password']] : MENUS[isStaffAcct() ? 'staff' : rl].concat(session.user.super && rl === 'admin' ? [['admins', 'Department Admins']] : []);
  menu = menu.map(([k, l]) => [k, l, p]);
  // a registered user who was given the Program Incharge role in this department gets the PI pages too
  const facPI = rl === 'faculty' && isPI() && !session.user.must_change;
  if (facPI) menu = menu.concat([['-', 'Program Incharge']], MENUS.pi.map(([k, l]) => [k, k === 'dashboard' ? 'PI Dashboard' : l, 'a']));
  const label = (session.user.super && rl === 'admin' ? 'Super Admin' : rl === 'admin' ? 'Department Admin' : rl === 'pi' || facPI ? 'Program Incharge' : isStaffAcct() ? 'Staff' : 'Faculty Portal') + ' · ' + DEPT;
  const here = location.hash.replace(/^#\/?/, '').split('/').slice(0, 2).join('/');
  app.innerHTML = `<div class="shell"><aside class="side"><div class="role">${esc(label)}</div>
    ${menu.map(([k, l, pp]) => k === '-' ? `<div class="role side-sep">${esc(l)}</div>` : `<a href="#/${pp}/${k}" class="${pp + '/' + k === here || (!here.includes('/') && k === active) ? 'active' : ''}">${l}</a>`).join('')}
    <button class="side-user" id="sideUser" title="My profile"><span class="av">${esc(initials(session.user.name))}</span><span><b>${esc(session.user.name)}</b><small>${esc(label.split(' · ')[0].replace('Faculty Portal', 'Faculty'))}</small></span></button>
    <button class="side-out" id="sideOut">Sign Out</button>
    </aside><main class="content" id="c">${inner || '<div class="empty">Loading…</div>'}</main></div>`;
  $('#sideUser').onclick = profilePanel;
  $('#sideOut').onclick = () => { setSession(null); location.hash = '#/login'; };
  return $('#c');
}
const table = (heads, rows) => rows.length
  ? `<div class="table-wrap"><table><thead><tr>${heads.map((h) => `<th class="${h.startsWith('#') ? 'num' : ''}">${h.replace('#', '')}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`
  : '<div class="empty">Nothing here yet.</div>';

// ---- shared helpers for the new pages ----
const thisMonth = () => new Date().toLocaleDateString('en-CA').slice(0, 7);
const monthLabel = (m) => (m ? new Date(m + '-01T00:00:00').toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }) : '');
const sessionOf = (day) => { const y = +String(day).slice(0, 4), mo = +String(day).slice(5, 7), s = mo >= 7 ? y : y - 1; return `${s}-${String((s + 1) % 100).padStart(2, '0')}`; };
const sessionChoices = () => { const c = sessionOf(new Date().toLocaleDateString('en-CA')), y = +c.slice(0, 4); return [y - 1, y, y + 1].map((s) => `${s}-${String((s + 1) % 100).padStart(2, '0')}`); };
const dmy = (v) => (v ? `${v.slice(8, 10)}/${v.slice(5, 7)}/${v.slice(0, 4)}` : '');
const hrs = (n) => `${Number(n || 0)} hr${Number(n) === 1 ? '' : 's'}`;
const rupees = (n) => Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const RATES = [200, 400, 800];
const timeOptions = (sel, half = true) => Array.from({ length: 29 }, (_, i) => 7 * 60 + i * 30).filter((m) => half || m % 60 === 0)
  .map((m) => { const v = `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; return `<option ${v === sel ? 'selected' : ''}>${v}</option>`; }).join('');
const minutes = (t) => { const [h, m] = String(t || '').split(':').map(Number); return h * 60 + m; };
function downloadCSV(name, rows) {
  const cell = (v) => { v = String(v ?? ''); if (/^[=+\-@]/.test(v)) v = "'" + v; return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; };
  const blob = new Blob(['\ufeff' + rows.map((r) => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
// Larger dialog with any content. Returns the dialog element.
function sheet(title, html, wide) {
  closeModal();
  const wrap = document.createElement('div');
  wrap.className = 'modal-bg'; wrap.id = 'modal';
  wrap.innerHTML = `<div class="modal sheet ${wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-labelledby="mTitle">
    <div class="sheet-head"><h3 id="mTitle">${esc(title)}</h3><button class="link-btn" data-x aria-label="Close">✕</button></div><div class="sheet-body">${html}</div></div>`;
  document.body.appendChild(wrap);
  wrap.querySelector('[data-x]').onclick = closeModal;
  wrap.onclick = (e) => { if (e.target === wrap) closeModal(); };
  document.addEventListener('keydown', escClose);
  return wrap;
}
// Searchable faculty picker: a filter box above a list
function facultyPicker(fac, selected, name = 'faculty_id') {
  return `<div class="picker"><input type="search" class="pick-q" placeholder="Search name, e-mail or UVFIN…" aria-label="Search faculty">
    <select name="${name}" class="pick-sel" size="6" required>${fac.map((f) => `<option value="${f.id}" ${String(f.id) === String(selected) ? 'selected' : ''}
      data-k="${esc((f.name + ' ' + f.email + ' ' + (f.uvfin || '')).toLowerCase())}">${esc(f.name)}${f.uvfin ? ' · ' + esc(f.uvfin) : ''} — ${esc(f.email)}</option>`).join('')}</select></div>`;
}
function wirePicker(root = document) {
  $$('.picker', root).forEach((p) => {
    const q = $('.pick-q', p), sel = $('.pick-sel', p);
    q.oninput = () => { const v = q.value.toLowerCase().trim(); let first = null;
      [...sel.options].forEach((o) => { const show = !v || o.dataset.k.includes(v); o.hidden = !show; if (show && !first) first = o; });
      if (first && (sel.selectedOptions[0] || {}).hidden !== false) first.selected = true; sel.dispatchEvent(new Event('change')); };
  });
}
// Month calendar with the number of classes on each day; clicking a day calls onPick(date)
function calendar(month, lectures, onPick, picked) {
  const y = +month.slice(0, 4), m = +month.slice(5, 7), first = new Date(y, m - 1, 1).getDay(), days = new Date(y, m, 0).getDate();
  const today = new Date().toLocaleDateString('en-CA');
  const cells = Array.from({ length: first }, () => '<div class="cal-d off"></div>');
  for (let i = 1; i <= days; i++) {
    const dt = `${month}-${String(i).padStart(2, '0')}`, n = lectures.filter((l) => l.lecture_date === dt && l.status !== 'rejected');
    const h = n.reduce((t, l) => t + Number(l.hours || 0), 0);
    cells.push(`<button type="button" class="cal-d ${dt === picked ? 'on' : ''} ${dt > today ? 'future' : ''}" data-day="${dt}" ${dt > today ? 'disabled' : ''}>
      <span>${i}</span>${n.length ? `<b>${n.length} · ${h}h</b>` : ''}</button>`);
  }
  const html = `<div class="calendar"><div class="cal-head">${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((x) => `<div>${x}</div>`).join('')}</div><div class="cal-grid">${cells.join('')}</div></div>`;
  setTimeout(() => $$('[data-day]').forEach((b) => (b.onclick = () => onPick(b.dataset.day))), 0);
  return html;
}
// Add-a-class form (used by faculty and by the office)
function classForm(allocs, date) {
  return allocs.length ? `<form id="cf"><div class="grid3">
    <div class="field" style="grid-column:span 2"><label>Allocated subject *</label><select name="appointment_id" required>${allocs.map((a) => `<option value="${a.id}">${esc(a.code)} – ${esc(a.subject_name)} (${esc(a.program)}, Sem ${esc(a.semester || '')}${a.section ? ', Sec ' + esc(a.section) : ''}, ${esc(a.type)})</option>`).join('')}</select></div>
    <div class="field"><label>Date *</label><input name="lecture_date" type="date" value="${date || ''}" max="${new Date().toLocaleDateString('en-CA')}" required></div>
    <div class="field"><label>Start *</label><select name="start_time">${timeOptions('10:00', false)}</select></div>
    <div class="field"><label>End *</label><select name="end_time">${timeOptions('11:00', false)}</select></div>
    <div class="field"><label>Total hours</label><div class="hours-out" id="hoursOut">1 hr</div></div>
  </div><label class="check-line"><input type="checkbox" id="halfHr"> Enable 30-minute intervals</label><div class="field"><label>Topic / remarks</label><input name="topic" maxlength="300" placeholder="Optional"></div>
  <button class="btn">Submit Attendance</button></form>` : '<p class="muted">No active subject allocation for this month.</p>';
}
function wireClassForm(onSubmit) {
  const f = $('#cf'); if (!f) return;
  const upd = () => { const h = (minutes(f.end_time.value) - minutes(f.start_time.value)) / 60; $('#hoursOut').textContent = h > 0 ? hrs(h) : '—'; $('#hoursOut').classList.toggle('bad', !(h > 0)); };
  f.start_time.onchange = () => { if (minutes(f.end_time.value) <= minutes(f.start_time.value)) { const i = f.start_time.selectedIndex + 2; if (f.end_time.options[i]) f.end_time.selectedIndex = i; } upd(); };
  f.end_time.onchange = upd; upd();
  $('#halfHr').onchange = (e) => { const half = e.target.checked, s0 = f.start_time.value, e0 = f.end_time.value;
    const near = (t) => (half || t.endsWith(':00') ? t : t.slice(0, 3) + '00');
    f.start_time.innerHTML = timeOptions(near(s0), half); f.end_time.innerHTML = timeOptions(near(e0), half); upd(); };
  f.onsubmit = async (e) => { e.preventDefault(); const fd = formData(f); if (minutes(fd.end_time) <= minutes(fd.start_time)) return toast('End time must be after start time', true); await onSubmit(fd); };
}
const attendanceRows = (list, canClear) => list.map((l, i) => `<tr><td>${i + 1}</td><td>${dmy(l.lecture_date)}</td><td>${esc(l.start_time ? l.start_time + '–' + l.end_time : '')}</td>
  <td>${esc(l.code)}</td><td>${esc(l.subject_name)}<br><span class="muted">${esc(l.program)} ${l.semester ? 'Sem ' + esc(l.semester) : ''}${l.section ? ' · Sec ' + esc(l.section) : ''}</span></td>
  <td>${esc(l.type || '')}</td><td class="num">${Number(l.hours)}</td><td class="num">${l.rate_per_hour ? '₹' + rupees(l.rate_per_hour) + '/hr' : '₹' + rupees(l.rate_per_lecture) + '/lec'}</td>
  <td class="num">₹${rupees(l.amount)}</td><td>${badge(l.billed ? 'billed' : l.status)}${l.remarks ? `<br><span class="muted">${esc(l.remarks)}</span>` : ''}</td>
  <td>${canClear(l) ? `<button class="btn sm ghost" data-clear="${l.id}">${isStaff() ? 'Clear' : 'Remove'}</button>` : ''}</td></tr>`);
const ATT_HEAD = ['SN.', 'Date', 'Time', 'Code', 'Subject', 'Type', '#Hours', '#Rate', '#Amount', 'Status', ''];
const attendanceCSV = (who, month, list) => downloadCSV(`attendance-${who}-${month || 'all'}.csv`, [['SN', 'Date', 'Start', 'End', 'Subject Code', 'Subject Name', 'Program', 'Semester', 'Section', 'Type', 'Hours', 'Rate', 'Amount', 'Status']]
  .concat(list.map((l, i) => [i + 1, l.lecture_date, l.start_time, l.end_time, l.code, l.subject_name, l.program, l.semester, l.section, l.type, l.hours, l.rate_per_hour || l.rate_per_lecture, l.amount, l.billed ? 'billed' : l.status])));
const statCards = (t) => `<div class="stats three"><div class="stat"><div class="n">${t.classes}</div><div class="l">Classes submitted</div></div>
  <div class="stat"><div class="n">${hrs(t.hours)}</div><div class="l">Total hours</div></div><div class="stat"><div class="n">₹${rupees(t.amount)}</div><div class="l">Total earnings</div></div></div>`;

// ===== faculty pages =====
const F = {};
// Program Incharge / staff account: no teaching pages, only the PI pages once the role is given
async function staffDashboard() {
  const c = shell('dashboard');
  const info = await api('/my/departments');
  const mine = info.departments, others = Object.keys(DEPTS).filter((k) => !mine.some((x) => x.dept === k));
  const progs = session.user.programs && session.user.programs.length ? session.user.programs.join(', ') : 'all programmes';
  c.innerHTML = `<div class="page-head"><div><h2>Welcome, ${esc(session.user.name)}</h2><p class="muted">Program Incharge / staff account · ${esc(DEPT)} – ${esc(DEPTS[DEPT].name)}</p></div></div>
    ${isPI() ? `<div class="notice" style="margin:0 0 18px"><div class="cal" aria-hidden="true"><i>ROLE</i><b>PI</b></div><div><h3>You are Program Incharge in ${esc(DEPT)}</h3>
      <p>Programmes: <strong>${esc(progs)}</strong>. <a href="#/a/appointments">Allot subjects to faculty →</a></p></div></div>`
      : `<div class="notice" style="margin:0 0 18px"><div class="cal" aria-hidden="true"><i>WAIT</i><b>…</b></div><div><h3>Waiting for the Program Incharge role</h3>
      <p>Your account is approved in ${esc(DEPT)}. The ${esc(DEPT)} administrator will give you the Program Incharge role; after that, sign in again to see the allotment pages.</p></div></div>`}
    <div class="panel"><h3>My departments</h3><div class="dept-tabs">
      ${mine.map((x) => `<button class="dept-tab ${x.dept === DEPT ? 'on' : ''}" data-sw="${x.dept}" ${x.status !== 'approved' ? 'disabled' : ''}>
        <b>${esc(x.dept)}</b> ${x.status === 'approved' ? (x.dept === DEPT ? '<span class="muted">(viewing)</span>' : (x.pi ? '<span class="muted">PI · switch →</span>' : '<span class="muted">switch →</span>')) : badge(x.status)}</button>`).join('')}
      ${others.length ? `<select id="joinSel"><option value="">+ Request access to another department…</option>${others.map((k) => `<option value="${k}">${k} – ${esc(DEPTS[k].name)}</option>`).join('')}</select>` : ''}
    </div></div>`;
  $$('[data-sw]').forEach((b) => (b.onclick = () => { if (b.dataset.sw !== DEPT) switchDept(b.dataset.sw); }));
  if ($('#joinSel')) $('#joinSel').onchange = (e) => { if (e.target.value) switchDept(e.target.value); };
}
F.dashboard = async () => {
  if (isStaffAcct()) return staffDashboard();
  const c = shell('dashboard');
  const demo = !!session.user.super; // main administrator in the Faculty view: sample data from the server
  const [list, who] = await Promise.all([api('/my/appointments'), demo ? api('/profile') : session.user]);
  const appts = list.filter((x) => x.status === 'accepted' || x.status === 'offered');
  const ses = sessionOf(new Date().toLocaleDateString('en-CA'));
  c.innerHTML = `<div class="page-head"><div><h2>${esc(fullName(who))}</h2><p class="muted">${esc(monthLabel(thisMonth()))} · Session ${esc(ses)}${demo ? ' · <span class="badge pending">Sample data – view only</span>' : ''}</p></div></div>
    <div class="panel"><div class="page-head" style="margin:0 0 10px"><h3 style="margin:0">My Allocated Subjects</h3><span class="badge completed">Session ${esc(ses)}</span></div>
    ${table(['Course', 'Sem', 'Sec', 'Subject', 'Type', '#Rate'], appts.map((x) => `<tr><td><b>${esc(x.program)}</b></td><td>${esc(x.semester || '')}</td><td>${esc(x.section || '')}</td>
      <td><b class="code">${esc(x.code)}</b><br>${esc(x.subject_name)}</td><td><span class="badge ${x.type === 'Practical' ? 'pending' : 'completed'}">${esc(x.type)}</span></td>
      <td class="num">${x.rate_per_hour ? '₹' + rupees(x.rate_per_hour) + '/hr' : money(x.rate_per_lecture) + '/lec'}</td></tr>`))}</div>`;
};

F.profile = async () => {
  const c = shell('profile');
  const p = await api('/profile');
  c.innerHTML = `<div class="page-head"><div><h2>My Profile</h2><p class="muted">These details are printed on your honorarium bill (Annexure-IV). Keep them correct.</p></div></div>
    <form id="f"><div class="panel">${billDetailsForm(p)}
      <div class="grid2">
        <div class="field"><label>Specialization</label><input name="specialization" value="${esc(p.specialization || '')}" maxlength="150"></div>
        <div class="field"><label>Experience (years)</label><input name="experience_years" value="${esc(p.experience_years ?? '')}" type="number" min="0" max="70"></div>
      </div></div>
      <button class="btn">Save Profile</button></form>`;
  $('#f').onsubmit = async (e) => {
    e.preventDefault();
    const fd = formData(e.target);
    const why = billDetailsProblem(fd);
    if (why) return toast(why, true);
    await run(() => api('/profile', { method: 'PUT', body: fd }), 'Profile saved');
    if (fd.name) setSession({ ...session, user: { ...session.user, name: fd.name } });
  };
};

F.appointments = async () => {
  const c = shell('appointments');
  const rows = await api('/my/appointments');
  c.innerHTML = `<div class="page-head"><div><h2>My Subjects</h2><p class="muted">Subjects allotted to you by the Program Incharge.</p></div></div>
    <div class="panel">${table(['Subject', 'Programme / Sem / Sec', 'Session', 'Type', '#Rate', 'Classes', 'Status', ''],
    rows.map((a) => `<tr><td><b>${esc(a.code)}</b> – ${esc(a.subject_name)}</td><td>${esc(a.program)} ${a.semester ? 'Sem ' + esc(a.semester) : ''}${a.section ? ' · Sec ' + esc(a.section) : ''}</td>
      <td>${esc(a.session)}</td><td>${esc(a.type)}</td><td class="num">${a.rate_per_hour ? '₹' + rupees(a.rate_per_hour) + '/hr' : money(a.rate_per_lecture) + '/lec'}</td><td>${a.lectures_logged}${a.max_lectures ? ' / ' + a.max_lectures : ''}</td>
      <td>${badge(a.status === 'accepted' ? 'active' : a.status)}</td>
      <td class="actions">${a.status === 'offered' ? `<button class="btn sm ok" data-acc="${a.id}">Accept</button><button class="btn sm ghost" data-dec="${a.id}">Decline</button>` : ''}
      <a class="btn sm ghost" href="#/letter/${a.id}">Letter</a></td></tr>`))}</div>`;
  $$('[data-acc]').forEach((b) => (b.onclick = async () => { await run(() => api(`/my/appointments/${b.dataset.acc}/respond`, { method: 'POST', body: { accept: true } }), 'Accepted'); F.appointments(); }));
  $$('[data-dec]').forEach((b) => (b.onclick = async () => { if (!confirm('Decline this subject?')) return; await run(() => api(`/my/appointments/${b.dataset.dec}/respond`, { method: 'POST', body: { accept: false } }), 'Declined'); F.appointments(); }));
};

let F_MONTH = null, F_DAY = '';
let F_VIEW = (() => { try { return localStorage.getItem('vfms_attview') || 'grid'; } catch (e) { return 'grid'; } })();
F.lectures = async () => {
  const c = shell('lectures');
  const month = F_MONTH || thisMonth();
  const [appts, all] = await Promise.all([api('/my/appointments'), api('/my/lectures')]);
  const active = appts.filter((a) => a.status === 'accepted');
  const list = all.filter((l) => String(l.lecture_date).slice(0, 7) === month).sort((p, q) => (p.lecture_date + p.start_time).localeCompare(q.lecture_date + q.start_time));
  const counted = list.filter((l) => l.status !== 'rejected');
  const totals = { classes: counted.length, hours: counted.reduce((t, l) => t + Number(l.hours || 0), 0), amount: counted.reduce((t, l) => t + Number(l.amount || 0), 0) };
  const grid = F_VIEW === 'grid';
  c.innerHTML = `<div class="page-head"><div><h2>Mark Attendance</h2><p class="muted">Record each class with its start and end time. The office verifies it before the bill.</p></div>
      <div class="actions"><div class="seg" role="group" aria-label="View"><button class="${grid ? '' : 'on'}" data-view="list">☰ List</button><button class="${grid ? 'on' : ''}" data-view="grid">▦ Grid</button></div>
        <input type="month" id="mon" value="${month}" max="${thisMonth()}"><button class="btn sm ghost" id="csv">Export</button></div></div>
    ${statCards(totals)}
    ${grid ? `<div class="panel att-grid"><div><h3>${esc(monthLabel(month))}</h3>${calendar(month, list, (dt) => { F_DAY = dt; $('#cf') && ($('#cf').lecture_date.value = dt); $$('.cal-d').forEach((x) => x.classList.toggle('on', x.dataset.day === dt)); }, F_DAY)}</div>
      <div><h3>Add a class</h3>${classForm(active, F_DAY && F_DAY.startsWith(month) ? F_DAY : '')}</div></div>`
      : `<div class="panel list-form"><h3>Add a class</h3><p class="muted small">Fill in all fields for the class you took.</p>${classForm(active, F_DAY || new Date().toLocaleDateString('en-CA'))}</div>`}
    <div class="panel"><h3>Classes in ${esc(monthLabel(month))}</h3>${table(ATT_HEAD, attendanceRows(list, (l) => l.status === 'submitted'))}</div>`;
  $('#mon').onchange = (e) => { F_MONTH = e.target.value || thisMonth(); F_DAY = ''; F.lectures(); };
  $('#csv').onclick = () => attendanceCSV('my', month, list);
  $$('[data-view]').forEach((b) => (b.onclick = () => { F_VIEW = b.dataset.view; try { localStorage.setItem('vfms_attview', F_VIEW); } catch (e) { /* ignore */ } F.lectures(); }));
  wireClassForm(async (fd) => { await run(() => api('/my/lectures', { method: 'POST', body: fd }), 'Class submitted for verification'); F_DAY = fd.lecture_date; F_MONTH = fd.lecture_date.slice(0, 7); F.lectures(); });
  $$('[data-clear]').forEach((b) => (b.onclick = async () => { if (!confirm('Remove this class?')) return; await run(() => api('/my/lectures/' + b.dataset.clear, { method: 'DELETE' }), 'Removed'); F.lectures(); }));
};

// Attendance History: every class, with filters, totals, export and pages of 10
const HIST = { subject: '', period: 'all', month: '', status: '', newest: true, page: 1 };
F.history = async () => {
  const c = shell('history');
  const [all, appts] = await Promise.all([api('/my/lectures'), api('/my/appointments')]);
  const h = HIST, todayS = new Date().toLocaleDateString('en-CA');
  const wk = new Date(); wk.setDate(wk.getDate() - ((wk.getDay() + 6) % 7)); const weekStart = wk.toLocaleDateString('en-CA');
  const month = h.month || thisMonth();
  const list = all.filter((l) => (!h.subject || String(l.appointment_id) === h.subject) && (!h.status || (h.status === 'billed' ? l.billed : !l.billed && l.status === h.status))
    && (h.period === 'all' || (h.period === 'today' && l.lecture_date === todayS) || (h.period === 'week' && l.lecture_date >= weekStart && l.lecture_date <= todayS) || (h.period === 'month' && String(l.lecture_date).slice(0, 7) === month)))
    .sort((p, q) => (h.newest ? -1 : 1) * (p.lecture_date + (p.start_time || '')).localeCompare(q.lecture_date + (q.start_time || '')));
  const counted = list.filter((l) => l.status !== 'rejected');
  const t = { classes: counted.length, hours: counted.reduce((a, l) => a + Number(l.hours || 0), 0), amount: counted.reduce((a, l) => a + Number(l.amount || 0), 0),
    verified: counted.filter((l) => l.status === 'verified').reduce((a, l) => a + Number(l.amount || 0), 0) };
  const pages = Math.max(1, Math.ceil(list.length / 10)); h.page = Math.min(h.page, pages);
  const shown = list.slice((h.page - 1) * 10, h.page * 10);
  c.innerHTML = `<div class="page-head"><div><h2>Attendance History</h2><p class="muted">${esc(fullName(session.user))} · complete attendance record in ${esc(DEPT)}</p></div>
      <button class="btn sm ghost" id="exp" ${list.length ? '' : 'disabled'}>Export</button></div>
    <div class="stats three"><div class="stat"><div class="n">${t.classes}</div><div class="l">Classes (filtered)</div></div>
      <div class="stat"><div class="n">${hrs(t.hours)}</div><div class="l">Hours logged</div></div>
      <div class="stat"><div class="n">₹${rupees(t.amount)}</div><div class="l">Calculated earnings<br><span class="muted small">₹${rupees(t.verified)} verified</span></div></div></div>
    <form class="panel filters" id="hf">
      <select name="subject"><option value="">All subjects</option>${appts.map((a) => `<option value="${a.id}" ${String(a.id) === h.subject ? 'selected' : ''}>${esc(a.code)} – ${esc(a.subject_name)}${a.section ? ' (Sec ' + esc(a.section) + ')' : ''}</option>`).join('')}</select>
      <select name="period">${[['all', 'All time'], ['today', 'Today'], ['week', 'This week'], ['month', 'Select month']].map(([v, l]) => `<option value="${v}" ${v === h.period ? 'selected' : ''}>${l}</option>`).join('')}</select>
      ${h.period === 'month' ? `<input type="month" name="month" value="${month}" max="${thisMonth()}">` : ''}
      <select name="status">${[['', 'Any status'], ['submitted', 'Waiting verification'], ['verified', 'Verified'], ['billed', 'On a bill'], ['rejected', 'Rejected']].map(([v, l]) => `<option value="${v}" ${v === h.status ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <button type="button" class="btn sm ghost" id="sort">${h.newest ? '↓ Newest first' : '↑ Oldest first'}</button></form>
    <div class="panel">${list.length ? table(['SN.', 'Date', 'Code', 'Subject', 'Type', 'Time', '#Hours', '#Amount', 'Status', ''], shown.map((l, i) => `<tr><td>${(h.page - 1) * 10 + i + 1}</td><td>${dmy(l.lecture_date)}</td>
        <td>${esc(l.code)}</td><td>${esc(l.subject_name)}<br><span class="muted">${esc(l.program)} ${l.semester ? 'Sem ' + esc(l.semester) : ''}${l.section ? ' · Sec ' + esc(l.section) : ''}</span></td><td>${esc(l.type || '')}</td>
        <td>${esc(l.start_time ? l.start_time + ' – ' + l.end_time : '')}</td><td class="num">${Number(l.hours)}</td><td class="num">₹${rupees(l.amount)}</td>
        <td>${badge(l.billed ? 'billed' : l.status)}</td><td>${l.status === 'submitted' && !l.billed ? `<button class="btn sm ghost" data-clear="${l.id}">Cancel</button>` : ''}</td></tr>`))
        + `<div class="pager"><span class="muted small">Showing ${(h.page - 1) * 10 + 1} to ${(h.page - 1) * 10 + shown.length} of ${list.length} records</span>
          <span><button class="btn sm ghost" data-pg="${h.page - 1}" ${h.page <= 1 ? 'disabled' : ''}>‹ Prev</button> <b>${h.page} / ${pages}</b> <button class="btn sm ghost" data-pg="${h.page + 1}" ${h.page >= pages ? 'disabled' : ''}>Next ›</button></span></div>`
      : '<div class="empty">No records match these filters.</div>'}</div>`;
  const f = $('#hf');
  f.onchange = () => { const fd = formData(f); Object.assign(h, { subject: fd.subject || '', period: fd.period, month: fd.month || h.month, status: fd.status || '', page: 1 }); F.history(); };
  $('#sort').onclick = () => { h.newest = !h.newest; F.history(); };
  $$('[data-pg]').forEach((b) => (b.onclick = () => { h.page = Number(b.dataset.pg); F.history(); }));
  $('#exp').onclick = () => attendanceCSV('history', h.period === 'month' ? month : h.period, list);
  $$('[data-clear]').forEach((b) => (b.onclick = async () => { if (!confirm('Cancel this class? It has not been verified yet.')) return; await run(() => api('/my/lectures/' + b.dataset.clear, { method: 'DELETE' }), 'Cancelled'); F.history(); }));
};

// View Bill: pick a month, see the Annexure-IV bill built from the office-verified classes, print / save as PDF, and submit it
let F_BILL_MONTH = '';
F.bills = async () => {
  const c = shell('bills');
  if (!F_BILL_MONTH) { const last = new Date(); last.setDate(0); F_BILL_MONTH = last.toLocaleDateString('en-CA').slice(0, 7); }
  const month = F_BILL_MONTH;
  const [b, rows] = await Promise.all([api('/my/bill-preview?month=' + month), api('/my/bills')]);
  const can = !b.generated && b.items.length && !b.profile_missing.length;
  c.innerHTML = `<div class="page-head no-print"><div><h2>View Bill</h2><p class="muted">Official DAVV remuneration bill (Annexure-IV) – preview any month, then print / save as PDF and submit.</p></div>
      <div class="actions"><input type="month" id="bm" value="${month}" max="${thisMonth()}">
        <button class="btn sm ghost" id="pdf" ${b.items.length ? '' : 'disabled'}>⤓ Print / Save PDF</button>
        ${b.generated ? `<span class="badge ${esc(b.status)}">Bill No. ${b.id} · ${esc(b.status)}</span>` : `<button class="btn sm" id="sub" ${can ? '' : 'disabled'}>Submit bill</button>`}</div></div>
    <div class="no-print">
      ${b.profile_missing.length ? `<div class="lock-note">Complete your profile first: ${esc(b.profile_missing.join(', '))}. <a href="#/f/profile">Open My Profile →</a></div>` : ''}
      ${b.waiting ? `<div class="lock-note">${b.waiting} class(es) of ${esc(monthLabel(month))} are waiting for the office to verify them. Only verified classes appear on the bill.</div>` : ''}
      ${b.excluded ? `<div class="lock-note">${b.excluded} class(es) are left out because the bill would go above the ₹30,000 monthly limit.</div>` : ''}
      ${!b.generated && b.items.length ? '<p class="muted small">This is a preview. Click <b>Submit bill</b> to send it to the office – after that, classes of this month cannot be changed.</p>' : ''}
    </div>
    ${b.items.length ? `<div class="doc">${billHTML(b)}</div>`
      : `<div class="panel empty">No billable classes for ${esc(monthLabel(month))}.<br><span class="muted small">Classes appear here after the office verifies them${b.excluded ? ', and while the total stays within ₹30,000' : ''}.</span></div>`}
    ${rows.length ? `<div class="panel no-print"><h3>My submitted bills</h3>${table(['Bill No.', 'Month', '#Classes', '#Hours', '#Amount', 'Status', ''],
      rows.map((r) => `<tr><td>${r.id}</td><td>${esc(monthLabel(r.month || String(r.period_from).slice(0, 7)))}</td><td class="num">${r.total_lectures}</td><td class="num">${Number(r.total_hours || 0) || ''}</td><td class="num">${money(r.total_amount)}</td><td>${badge(r.status)}</td><td><button class="btn sm ghost" data-m="${esc(r.month || String(r.period_from).slice(0, 7))}">View</button></td></tr>`))}</div>` : ''}`;
  $('#bm').onchange = (e) => { if (e.target.value) { F_BILL_MONTH = e.target.value; F.bills(); } };
  $('#pdf').onclick = () => window.print();
  $$('[data-m]').forEach((x) => (x.onclick = () => { F_BILL_MONTH = x.dataset.m; F.bills(); }));
  if ($('#sub')) $('#sub').onclick = async () => {
    if (!confirm(`Submit your bill for ${monthLabel(month)} (${money(b.total_amount)})? After this, classes of this month cannot be changed.`)) return;
    const r = await run(() => api('/my/bills', { method: 'POST', body: { month } }));
    toast(`Bill No. ${r.id} submitted: ${hrs(r.total_hours)}, ${money(r.total_amount)}`); F.bills();
  };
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

// ===== admin (Program Incharge) pages =====
const A = {};
const decide = async (id, status, after) => { await run(() => api('/admin/faculty/' + id, { method: 'PATCH', body: { status } }), status === 'approved' ? 'Approved' : 'Updated'); after(); };
A.dashboard = async () => {
  if (isPI()) return PI.dashboard();
  const c = shell('dashboard');
  const [s, pending] = await Promise.all([api('/admin/stats'), api('/admin/faculty?status=pending')]);
  const card = (n, l, href) => `<a class="stat" href="${href}" style="color:inherit"><div class="n">${n}</div><div class="l">${l}</div></a>`;
  c.innerHTML = `<div class="page-head"><div><h2>Welcome ${esc(session.user.name)}</h2><p class="muted">Overview for ${esc(monthLabel(thisMonth()))} · ${esc(CONFIG.institute)}</p></div>
      <span class="badge completed">Session ${esc(s.session)}</span></div>
    <div class="stats">
      ${card(s.pending_registrations, 'Faculty awaiting approval', '#/a/faculty')}
      ${card(s.faculty, 'Approved faculty', '#/a/faculty')}
      ${card(s.active_appointments, 'Active subject allocations', '#/a/appointments')}
      ${card(s.lectures_to_verify, 'Classes to verify', '#/a/lectures')}
      ${card(hrs(s.hours_this_month), 'Hours this month', '#/a/attendance')}
      ${card(s.bills_this_month, 'Bills this month', '#/a/bills')}
      ${card(money(s.unpaid_amount), 'Bills not yet paid', '#/a/bills')}
      ${card(s.reset_requests, 'Password reset requests', '#/a/faculty')}
    </div>
    <div class="panel"><h3>Faculty remaining for registration approval <span class="badge pending">${pending.length}</span></h3>
      ${pending.length ? table(['Faculty Name', 'UVFIN', 'Qualification', 'Registered', ''], pending.map((f) => `<tr><td><b>${esc(f.name)}</b><br><span class="muted">${esc(f.email)}</span></td>
        <td>${esc(f.uvfin || '—')}</td><td>${esc(f.qualification || '')}</td><td>${d(f.joined_at)}</td>
        <td class="actions"><button class="btn sm ghost" data-view="${f.id}">View</button><button class="btn sm ok" data-ok="${f.id}">Approve</button><button class="btn sm ghost" data-no="${f.id}">Reject</button></td></tr>`))
        : '<div class="empty">No faculty pending approval right now.</div>'}</div>`;
  $$('[data-ok]').forEach((b) => (b.onclick = () => decide(b.dataset.ok, 'approved', A.dashboard)));
  $$('[data-no]').forEach((b) => (b.onclick = () => { if (confirm('Reject this registration?')) decide(b.dataset.no, 'rejected', A.dashboard); }));
  $$('[data-view]').forEach((b) => (b.onclick = () => facultyProfile(b.dataset.view, A.dashboard)));
};

// Faculty profile dialog: details, UVFIN, enable/disable, allocations
async function facultyProfile(id, after) {
  const f = await run(() => api('/admin/faculty/' + id));
  const row = (l, v) => `<div><span class="muted">${l}</span><b>${v || '—'}</b></div>`;
  const dlg = sheet('Faculty Profile & Actions', `
    <div class="prof-top"><div><span class="muted">FACULTY MEMBER</span><h3>${esc(f.name)}</h3></div>
      <div class="kv">${row('Qualification', esc(f.qualification))}${row('UVFIN', esc(f.uvfin))}${row('Registered', d(f.created_at))}${row('Last login', f.last_login ? d(f.last_login) : '')}
        ${row('Approval', badge(f.status))}${row('Account', f.active ? '<span class="badge approved">Active</span>' : '<span class="badge rejected">Disabled</span>')}</div>
      ${f.active_by ? `<p class="muted small">${f.active ? 'Enabled' : 'Disabled'} by ${esc(f.active_by)}</p>` : ''}</div>
    <h4>Personal information</h4><div class="kv">${row('E-mail', esc(f.email))}${row('Phone', esc(f.phone))}${row('Designation', esc(f.designation))}${row('Organization', esc(f.organization))}${row('Address', esc(f.address))}</div>
    <h4>Bank &amp; identity <button class="reveal" id="pRev">Show</button></h4>
    <div class="kv">${row('Bank', esc(f.bank_name))}${row('Account No.', `<span id="pAcct">${esc(f.account_no)}</span>`)}${row('IFSC', esc(f.ifsc))}${row('PAN', `<span id="pPan">${esc(f.pan)}</span>`)}${row('Aadhaar', `<span id="pAad">${esc(f.aadhaar)}</span>`)}${row('TDS %', esc(f.tds_percent))}</div>
    ${f.profile_missing.length ? `<p class="badge pending">Profile incomplete: ${esc(f.profile_missing.join(', '))}</p>` : ''}
    <h4>Subjects allocated (${f.allocations.length})</h4>
    ${f.allocations.length ? `<ul class="plain">${f.allocations.map((a) => `<li>${esc(a.code)} – ${esc(a.subject_name)} · ${esc(a.program)} ${a.semester ? 'Sem ' + esc(a.semester) : ''}${a.section ? ' Sec ' + esc(a.section) : ''} · ${esc(a.type)} · ${a.rate_per_hour ? '₹' + rupees(a.rate_per_hour) + '/hr' : ''} · ${esc(a.session)}</li>`).join('')}</ul>` : '<p class="muted">None yet.</p>'}
    <h4>Assign UVFIN</h4><form id="uvf" class="inline-form"><div class="field"><input name="uvfin" value="${esc(f.uvfin || '')}" maxlength="20" placeholder="Leave empty to create one automatically" style="text-transform:uppercase"></div><button class="btn sm">Assign UVFIN</button></form>
    <div class="sheet-actions">
      <button class="btn sm ${f.active ? 'danger' : 'ok'}" id="pAct">${f.active ? 'Disable Faculty' : 'Enable Faculty'}</button>
      ${f.status !== 'approved' ? `<button class="btn sm ok" id="pApprove">Approve</button>` : f.kind === 'staff' ? (isPI() ? '' : '<a class="btn sm ghost" href="#/a/pis">Give PI role</a>') : `<a class="btn sm ghost" href="#/a/appointments" id="pAlloc">Allocate Subject</a>`}
      ${isPI() ? '' : '<button class="btn sm ghost" id="pEdit">Edit details</button><button class="btn sm ghost" id="pReset">Reset password</button>'}
    </div>`, true);
  $('#pRev', dlg).onclick = async () => { const r = await run(() => api(`/admin/faculty/${id}/reveal`)); $('#pAcct', dlg).textContent = r.account_no || ''; $('#pPan', dlg).textContent = r.pan || ''; $('#pAad', dlg).textContent = r.aadhaar || ''; $('#pRev', dlg).remove(); };
  $('#uvf', dlg).onsubmit = async (e) => { e.preventDefault(); const r = await run(() => api(`/admin/faculty/${id}/uvfin`, { method: 'POST', body: formData(e.target) })); toast('UVFIN ' + r.uvfin + ' assigned'); facultyProfile(id, after); after && after(); };
  $('#pAct', dlg).onclick = async () => { if (f.active && !confirm(`Disable ${f.name}? They will not be able to sign in to ${DEPT}.`)) return; await run(() => api(`/admin/faculty/${id}/active`, { method: 'PATCH', body: { active: !f.active } }), f.active ? 'Disabled' : 'Enabled'); facultyProfile(id, after); after && after(); };
  if ($('#pAlloc', dlg)) $('#pAlloc', dlg).onclick = () => { ALLOC_FAC = id; closeModal(); };
  if ($('#pApprove', dlg)) $('#pApprove', dlg).onclick = async () => { closeModal(); await decide(id, 'approved', after); };
  if ($('#pEdit', dlg)) $('#pEdit', dlg).onclick = () => editFaculty(f, after);
  if ($('#pReset', dlg)) $('#pReset', dlg).onclick = async () => {
    if (!confirm('Reset this faculty member\'s password?')) return;
    const r = await run(() => api(`/admin/faculty/${id}/reset-password`, { method: 'POST' }));
    prompt('Temporary password – share it privately with the faculty member (they must change it after signing in):', r.temporary_password);
  };
}
function editFaculty(f, after) {
  const dlg = sheet('Edit faculty details', `<form id="ef">${billDetailsForm(f)}<p class="muted small">Masked values (•••) stay unchanged unless you type a new value.</p><button class="btn">Save changes</button></form>`, true);
  $('#ef', dlg).onsubmit = async (e) => {
    e.preventDefault();
    const fd = formData(e.target);
    await run(() => api(`/admin/faculty/${f.id}/profile`, { method: 'PUT', body: fd }), 'Details saved');
    closeModal(); after && after();
  };
}

let ALLOC_FAC = null;
const FAC_STATE = { status: 'approved', active: '', q: '' };
A.faculty = async () => {
  const c = shell('faculty');
  const st = FAC_STATE;
  const rows = await api(`/admin/faculty?status=${st.status}&active=${st.active}&q=${encodeURIComponent(st.q)}`);
  c.innerHTML = `<div class="page-head"><div><h2>Faculty Management</h2><p class="muted">All registered visiting faculty members in ${esc(DEPT)}</p></div>
      <div class="actions"><button class="btn sm ghost" id="exp">Export</button><button class="btn sm" id="pend">Review Pending Approvals</button></div></div>
    <form class="panel filters" id="flt"><input type="search" name="q" value="${esc(st.q)}" placeholder="Search by name, e-mail or UVFIN…">
      <select name="status">${[['approved', 'Approved Faculty'], ['pending', 'Pending Approval'], ['rejected', 'Rejected Applications'], ['all', 'All Faculty (Except Rejected)']].map(([v, l]) => `<option value="${v}" ${v === st.status ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <select name="active">${[['', 'Any status'], ['active', 'Active'], ['inactive', 'Inactive']].map(([v, l]) => `<option value="${v}" ${v === st.active ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <button class="btn sm">Filter</button></form>
    <div class="panel">${table(['UVFIN', 'Faculty Name', 'Qualification', 'Status', 'Allocate Subject', 'Actions'],
    rows.map((f) => `<tr><td>${f.uvfin ? esc(f.uvfin) : '<span class="badge pending">Pending</span>'}</td>
      <td><b>${esc(f.name)}</b><br><span class="muted">${esc(f.email)}</span>${f.reset_requested ? '<br><span class="badge pending">reset requested</span>' : ''}${f.other_depts ? `<br><span class="muted">Also in ${esc(f.other_depts)}</span>` : ''}${f.kind === 'staff' ? '<br><span class="badge pending">PI / staff account</span>' : ''}${f.pi ? `<br><span class="badge completed">Program Incharge${f.pi_programs.length ? ' · ' + esc(f.pi_programs.join(', ')) : ''}</span>` : ''}</td>
      <td>${esc(f.qualification || '')}</td>
      <td>${f.status !== 'approved' ? badge(f.status) : f.active ? '<span class="badge approved">Active</span>' : '<span class="badge rejected">Inactive</span>'}${f.active_by ? `<br><span class="muted small">${f.active ? 'Enabled' : 'Disabled'} by ${esc(f.active_by)}</span>` : ''}</td>
      <td>${f.status === 'approved' && f.active && f.kind !== 'staff' ? `<button class="btn sm ok" data-alloc="${f.id}">Allocate Subject</button>` : ''}</td>
      <td class="actions"><button class="btn sm ghost" data-view="${f.id}">View</button>
        ${f.status === 'pending' ? `<button class="btn sm ok" data-ok="${f.id}">Approve</button><button class="btn sm ghost" data-no="${f.id}">Reject</button>` : ''}
        ${f.status === 'rejected' ? `<button class="btn sm ghost" data-ok="${f.id}">Approve</button>` : ''}
        ${f.status === 'approved' ? `<button class="btn sm ${f.active ? 'ghost' : 'ok'}" data-act="${f.id}" data-on="${f.active ? '' : '1'}">${f.active ? 'Disable' : 'Enable'}</button>` : ''}</td></tr>`))}
      <p class="muted small">Showing ${rows.length} record${rows.length === 1 ? '' : 's'}</p></div>`;
  $('#flt').onsubmit = (e) => { e.preventDefault(); Object.assign(FAC_STATE, formData(e.target)); A.faculty(); };
  $('#flt').status.onchange = $('#flt').active.onchange = () => $('#flt').requestSubmit();
  $('#pend').onclick = () => { FAC_STATE.status = 'pending'; A.faculty(); };
  $('#exp').onclick = () => downloadCSV(`faculty-${DEPT}.csv`, [['UVFIN', 'Name', 'E-mail', 'Phone', 'Qualification', 'Designation', 'Organization', 'Approval', 'Active', 'Bank', 'IFSC', 'Registered']]
    .concat(rows.map((f) => [f.uvfin, f.name, f.email, f.phone, f.qualification, f.designation, f.organization, f.status, f.active ? 'Active' : 'Inactive', f.bank_name, f.ifsc, isoDay(f.joined_at)])));
  $$('[data-view]').forEach((b) => (b.onclick = () => facultyProfile(b.dataset.view, A.faculty)));
  $$('[data-ok]').forEach((b) => (b.onclick = () => decide(b.dataset.ok, 'approved', A.faculty)));
  $$('[data-no]').forEach((b) => (b.onclick = () => { if (confirm('Reject this registration?')) decide(b.dataset.no, 'rejected', A.faculty); }));
  $$('[data-alloc]').forEach((b) => (b.onclick = () => { ALLOC_FAC = b.dataset.alloc; location.hash = '#/a/appointments'; }));
  $$('[data-act]').forEach((b) => (b.onclick = async () => {
    const on = !!b.dataset.on;
    if (!on && !confirm(`Disable this faculty member? They will not be able to sign in to ${DEPT}.`)) return;
    await run(() => api(`/admin/faculty/${b.dataset.act}/active`, { method: 'PATCH', body: { active: on } }), on ? 'Enabled' : 'Disabled'); A.faculty();
  }));
};

A.subjects = async () => {
  if (isPI()) return PI.subjects();
  const c = shell('subjects');
  const rows = await api('/admin/subjects');
  const progs = [...new Set(rows.map((r) => r.program))];
  c.innerHTML = `<div class="page-head"><div><h2>Subject List</h2><p class="muted">Programmes, semesters and subject codes of ${esc(DEPT)}. Subjects are allocated to faculty from this list.</p></div></div>
    <div class="grid2 top">
    <div class="panel"><h3>Add subject</h3><form id="f"><div class="grid2">
      <div class="field"><label>Code *</label><input name="code" required placeholder="IC-501D" maxlength="20"></div>
      <div class="field"><label>Subject name *</label><input name="name" required maxlength="150"></div>
      <div class="field"><label>Programme *</label><input name="program" required placeholder="MCA" list="progs" maxlength="80"></div>
      <div class="field"><label>Semester</label><select name="semester"><option value="">—</option>${Array.from({ length: 10 }, (_, i) => `<option>${i + 1}</option>`).join('')}</select></div>
    </div><datalist id="progs">${progs.map((p) => `<option value="${esc(p)}">`).join('')}</datalist>
    <button class="btn">Add Subject</button></form></div>
    <div class="panel"><h3>Add many at once</h3><form id="bf"><div class="field"><label>One subject per line: <code>code, name, programme, semester</code> (copy from Excel works too)</label>
      <textarea name="text" rows="6" placeholder="IC-101, Mathematics-I, MCA, 1&#10;IC-103B, Digital Electronics, MCA, 1"></textarea></div><button class="btn">Import</button></form></div></div>
    <div class="panel"><div class="filters"><select id="pf"><option value="">All programmes</option>${progs.map((p) => `<option>${esc(p)}</option>`).join('')}</select>
      <input type="search" id="sq" placeholder="Search code or name…"></div>
      <div id="st">${table(['Code', 'Subject', 'Programme', 'Semester', ''], rows.map((s) => `<tr data-p="${esc(s.program)}" data-k="${esc((s.code + ' ' + s.name).toLowerCase())}"><td>${esc(s.code)}</td><td>${esc(s.name)}</td><td>${esc(s.program)}</td><td>${esc(s.semester || '')}</td><td><button class="btn sm ghost" data-del="${s.id}">Delete</button></td></tr>`))}</div></div>`;
  const filt = () => { const p = $('#pf').value, q = $('#sq').value.toLowerCase(); $$('#st tbody tr').forEach((tr) => { tr.hidden = (p && tr.dataset.p !== p) || (q && !tr.dataset.k.includes(q)); }); };
  $('#pf').onchange = filt; $('#sq').oninput = filt;
  $('#f').onsubmit = async (e) => { e.preventDefault(); await run(() => api('/admin/subjects', { method: 'POST', body: formData(e.target) }), 'Subject added'); A.subjects(); };
  $('#bf').onsubmit = async (e) => {
    e.preventDefault();
    const r = await run(() => api('/admin/subjects/bulk', { method: 'POST', body: formData(e.target) }));
    modal({ title: 'Import finished', ok: !r.errors.length, text: `${r.added} added, ${r.skipped} already existed.${r.errors.length ? ' Problems: ' + r.errors.join('; ') : ''}`, buttons: [{ label: 'OK', primary: true, onClick: A.subjects }] });
  };
  $$('[data-del]').forEach((b) => (b.onclick = async () => { if (!confirm('Delete this subject?')) return; await run(() => api('/admin/subjects/' + b.dataset.del, { method: 'DELETE' }), 'Deleted'); A.subjects(); }));
};

let ALLOC_SHOW_ALL = true;
A.appointments = async () => {
  const c = shell('appointments');
  const [rows, fac0, subs] = await Promise.all([api('/admin/appointments'), api('/admin/faculty?status=approved&active=active'), api('/admin/subjects')]);
  const fac = fac0.filter((f) => f.kind !== 'staff'); // PI / staff accounts are not allotted subjects
  const myProgs = isPI() && session.user.programs ? session.user.programs : [];
  const progs = [...new Set(subs.map((s) => s.program).concat(myProgs))].sort();
  const NEW = '__new';
  const pre = ALLOC_FAC; ALLOC_FAC = null;
  const shown = rows.filter((a) => (ALLOC_SHOW_ALL || !pre || String(a.faculty_id) === String(pre)));
  const scope = isPI() ? (session.user.programs && session.user.programs.length ? session.user.programs.join(', ') : 'all programmes') : '';
  c.innerHTML = `<div class="page-head"><div><h2>Subject Allocation</h2><p class="muted">Allot subjects to enrolled (approved) faculty with type and per-hour rate${scope ? ' · your programmes: <b>' + esc(scope) + '</b>' : ''}</p></div></div>
    <div class="panel"><h3>Assign New Subject</h3>${fac.length ? `<form id="f">
      <div class="field"><label>Select Faculty (Name or UVFIN) *</label>${facultyPicker(fac, pre)}</div>
      <div class="grid3">
        <div class="field"><label>Program Name *</label><select name="program" required><option value="">Select Program</option>${progs.map((p) => `<option>${esc(p)}</option>`).join('')}${myProgs.length ? '' : `<option value="${NEW}">+ Type a new programme</option>`}</select>
          <input name="new_program" maxlength="80" placeholder="Type programme name" hidden></div>
        <div class="field"><label>Semester *</label><select name="semester" disabled><option value="">Select Sem</option></select>
          <input name="new_semester" maxlength="10" placeholder="Type semester, e.g. 3" hidden></div>
        <div class="field"><label>Section</label><select name="section"><option value="">N/A</option><option value="A">Section A</option><option value="B">Section B</option><option value="C">Section C</option></select></div>
        <div class="field"><label>Academic Session *</label><select name="session">${sessionChoices().map((s, i) => `<option ${i === 1 ? 'selected' : ''}>${s}</option>`).join('')}</select></div>
        <div class="field" style="grid-column:span 2"><label>Subject (Name – Code) *</label><select name="subject_id" required disabled><option value="">Select Subject</option></select>
          <div class="grid2 new-sub" hidden><input name="new_code" maxlength="20" placeholder="Subject code, e.g. IC-702B" style="text-transform:uppercase"><input name="new_name" maxlength="150" placeholder="Subject name"></div></div>
        <div class="field"><label>Type *</label><select name="type" required><option value="">Select…</option><option>Theory</option><option>Practical</option></select></div>
        <div class="field"><label>Per Hour Rate (₹) *</label><select name="rate_per_hour" required><option value="">Select Rate…</option>${RATES.map((r) => `<option value="${r}">₹ ${r}</option>`).join('')}</select></div>
      </div><button class="btn">Assign Subject</button></form>` : '<p class="muted">No approved, active faculty yet.</p>'}</div>
    <div class="panel"><div class="page-head" style="margin:0 0 10px"><h3 style="margin:0">Current Allocations (${shown.filter((a) => a.status !== 'revoked').length})</h3>
      <div class="filters">${pre ? `<button class="btn sm ghost" id="tog">${ALLOC_SHOW_ALL ? 'Showing all faculty' : 'Showing selected faculty'}</button>` : ''}
        <label class="muted small"><input type="checkbox" id="rv"> show revoked</label><input type="search" id="aq" placeholder="Search allocations…"></div></div>
      <div id="at">${table(['Faculty', 'Course Details', 'Subject', 'Details', 'Session', 'Classes', 'Action'],
      shown.map((a) => `<tr data-k="${esc((a.faculty_name + ' ' + a.faculty_email + ' ' + a.code + ' ' + a.subject_name + ' ' + a.program).toLowerCase())}" data-rv="${a.status === 'revoked' ? 1 : ''}" ${a.status === 'revoked' ? 'hidden' : ''}>
        <td><b>${esc(a.faculty_name)}</b><br><span class="muted">${esc(a.faculty_email)}</span></td>
        <td>${esc(a.program)}<br><span class="muted">${a.semester ? 'Sem ' + esc(a.semester) : ''}${a.section ? ' • Sec ' + esc(a.section) : ''}</span></td>
        <td><b>${esc(a.code)}</b><br>${esc(a.subject_name)}</td>
        <td><span class="badge ${a.type === 'Practical' ? 'pending' : 'completed'}">${esc(String(a.type).toUpperCase())}</span><br>${a.rate_per_hour ? '₹' + rupees(a.rate_per_hour) + '/hr' : money(a.rate_per_lecture) + '/lec'}</td>
        <td>${esc(a.session)}</td><td>${a.lectures_logged}</td>
        <td class="actions">${a.status === 'revoked' ? `${badge('revoked')}<button class="btn sm ghost" data-restore="${a.id}">Restore</button>` : `<button class="btn sm ghost" data-edit="${a.id}">Edit</button><button class="btn sm ghost" data-revoke="${a.id}">Revoke</button>`}
          <a class="btn sm ghost" href="#/letter/${a.id}">Letter</a></td></tr>`))}</div></div>`;
  const f = $('#f');
  if (f) {
    wirePicker(f);
    // a value that is not in a list can be typed: "+ Type a new …" shows a box under the list
    const typed = (sel, box, on) => { box.hidden = !on; box.required = on; if (!on) box.value = ''; };
    const prog = () => (f.program.value === NEW ? f.new_program.value.trim() : f.program.value);
    const sem = () => (f.semester.value === NEW ? f.new_semester.value.trim() : f.semester.value);
    const setSems = () => { typed(f.program, f.new_program, f.program.value === NEW);
      const sems = [...new Set(subs.filter((s) => s.program === prog()).map((s) => s.semester))].sort((p, q) => +p - +q);
      f.semester.innerHTML = '<option value="">Select Sem</option>' + sems.map((s) => `<option value="${esc(s)}">${s ? 'Semester ' + esc(s) : '(no semester)'}</option>`).join('') + `<option value="${NEW}">+ Type a new semester</option>`;
      f.semester.disabled = !f.program.value; setSubs(); };
    const setSubs = () => { typed(f.semester, f.new_semester, f.semester.value === NEW);
      const list = subs.filter((s) => s.program === prog() && String(s.semester) === sem());
      f.subject_id.innerHTML = '<option value="">Select Subject</option>' + list.map((s) => `<option value="${s.id}">${esc(s.name)} – ${esc(s.code)}</option>`).join('') + `<option value="${NEW}">+ Type a new subject</option>`;
      f.subject_id.disabled = !f.semester.value; newSub(); };
    const newSub = () => { const on = f.subject_id.value === NEW; $('.new-sub', f).hidden = !on; f.new_code.required = f.new_name.required = on; };
    f.program.onchange = setSems; f.semester.onchange = setSubs; f.new_program.oninput = () => { if (f.semester.value !== NEW) setSems(); };
    f.subject_id.onchange = () => { newSub(); const s = subs.find((x) => String(x.id) === f.subject_id.value); if (s && !f.type.value) f.type.value = /lab|practical/i.test(s.name) ? 'Practical' : 'Theory'; };
    f.onsubmit = async (e) => {
      e.preventDefault();
      if (!f.faculty_id.value) return toast('Select a faculty member', true);
      const body = formData(f);
      body.program = prog(); body.semester = sem();
      if (body.subject_id === NEW) { body.subject_id = ''; } else { delete body.new_code; delete body.new_name; }
      delete body.new_program; delete body.new_semester;
      await run(() => api('/admin/appointments', { method: 'POST', body }), 'Subject assigned');
      ALLOC_FAC = f.faculty_id.value; A.appointments();
    };
  }
  const filt = () => { const q = $('#aq').value.toLowerCase(), rv = $('#rv').checked; $$('#at tbody tr').forEach((tr) => { tr.hidden = (q && !tr.dataset.k.includes(q)) || (!rv && tr.dataset.rv); }); };
  $('#aq').oninput = filt; $('#rv').onchange = filt;
  if ($('#tog')) $('#tog').onclick = () => { ALLOC_SHOW_ALL = !ALLOC_SHOW_ALL; ALLOC_FAC = pre; A.appointments(); };
  $$('[data-revoke]').forEach((b) => (b.onclick = async () => { if (!confirm('Revoke this allocation? The faculty member can no longer record classes for it.')) return; await run(() => api('/admin/appointments/' + b.dataset.revoke, { method: 'PATCH', body: { status: 'revoked' } }), 'Revoked'); A.appointments(); }));
  $$('[data-restore]').forEach((b) => (b.onclick = async () => { await run(() => api('/admin/appointments/' + b.dataset.restore, { method: 'PATCH', body: { status: 'accepted' } }), 'Restored'); A.appointments(); }));
  $$('[data-edit]').forEach((b) => (b.onclick = () => {
    const a = rows.find((x) => String(x.id) === b.dataset.edit);
    const dlg = sheet('Edit Allocation', `<p><b>${esc(a.faculty_name)}</b> · ${esc(a.code)} – ${esc(a.subject_name)} (${esc(a.program)})</p><form id="ea"><div class="grid3">
      <div class="field"><label>Section</label><select name="section">${['', 'A', 'B', 'C'].map((s) => `<option value="${s}" ${s === (a.section || '') ? 'selected' : ''}>${s ? 'Section ' + s : 'N/A'}</option>`).join('')}</select></div>
      <div class="field"><label>Type</label><select name="type">${['Theory', 'Practical'].map((t) => `<option ${t === a.type ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
      <div class="field"><label>Per Hour Rate (₹)</label><select name="rate_per_hour">${RATES.concat(RATES.includes(+a.rate_per_hour) || !a.rate_per_hour ? [] : [+a.rate_per_hour]).map((r) => `<option value="${r}" ${+a.rate_per_hour === r ? 'selected' : ''}>₹ ${r}</option>`).join('')}</select></div>
    </div><p class="muted small">The new rate applies to classes that are not yet on a bill.</p><button class="btn">Save</button></form>`);
    $('#ea', dlg).onsubmit = async (e) => { e.preventDefault(); await run(() => api('/admin/appointments/' + a.id, { method: 'PATCH', body: formData(e.target) }), 'Allocation updated'); closeModal(); A.appointments(); };
  }));
};

const ATT = { faculty: null, month: null, day: '', show: false };
A.attendance = async () => {
  const c = shell('attendance');
  const fac = await api('/admin/faculty?status=approved');
  const month = ATT.month || thisMonth();
  c.innerHTML = `<div class="page-head"><div><h2>Attendance Records</h2><p class="muted">Choose a faculty member to see, add or clear their classes</p></div></div>
    <div class="panel"><form id="pick" class="grid2"><div class="field"><label>Faculty Search</label>${facultyPicker(fac, ATT.faculty)}</div>
      <div><div class="field"><label>Month</label><input type="month" name="month" value="${month}" max="${thisMonth()}"></div><button class="btn">Show Attendance</button></div></form></div>
    <div id="attOut">${ATT.faculty ? '<div class="empty">Loading…</div>' : '<div class="empty">Search or select a faculty member above to view their attendance history.</div>'}</div>`;
  wirePicker($('#pick'));
  $('#pick').onsubmit = (e) => { e.preventDefault(); const fd = formData(e.target); ATT.faculty = fd.faculty_id; ATT.month = fd.month || thisMonth(); ATT.day = ''; A.attendance(); };
  if (!ATT.faculty) return;
  const r = await api(`/admin/attendance?faculty_id=${ATT.faculty}&month=${month}`);
  const out = $('#attOut');
  out.innerHTML = `<div class="page-head"><div><h2>${esc(r.faculty.name)}</h2><p class="muted">${esc(monthLabel(month))} · Session ${esc(sessionOf(month + '-01'))}${r.faculty.uvfin ? ' · UVFIN ' + esc(r.faculty.uvfin) : ''}${r.faculty.active ? '' : ' · <b>Disabled</b>'}</p></div>
      <div class="actions"><button class="btn sm ${ATT.show ? 'ghost' : ''}" id="tgl">${ATT.show ? 'Hide Editor' : 'Add / Clear Attendance'}</button><button class="btn sm ghost" id="csv">Export</button>
      ${r.bill && r.bill.id ? `<a class="btn sm ghost" href="#/bill/${r.bill.id}">Bill No. ${r.bill.id}</a>` : `<button class="btn sm ok" id="mkBill" ${r.totals.classes ? '' : 'disabled'}>Generate Bill</button>`}</div></div>
    ${statCards(r.totals)}
    ${ATT.show ? `<div class="panel att-grid"><div><h3>${esc(monthLabel(month))}</h3>${calendar(month, r.lectures, (dt) => { ATT.day = dt; $('#cf') && ($('#cf').lecture_date.value = dt); $$('.cal-d').forEach((x) => x.classList.toggle('on', x.dataset.day === dt)); }, ATT.day)}</div>
      <div><h3>Record ${ATT.day ? 'for ' + dmy(ATT.day) : 'a class'}</h3>${r.bill && r.bill.id
        ? `<div class="lock-note">The bill for ${esc(monthLabel(month))} is already generated (Bill No. ${r.bill.id}). To add or clear classes, delete that bill in Bill Generation first.</div>`
        : `<p class="muted small">Classes entered here are marked verified.</p>${classForm(r.allocations, ATT.day)}`}</div></div>` : ''}
    <div class="panel">${table(ATT_HEAD, attendanceRows(r.lectures, (l) => !l.billed))}</div>`;
  $('#tgl').onclick = () => { ATT.show = !ATT.show; A.attendance(); };
  $('#csv').onclick = () => attendanceCSV(r.faculty.name.replace(/\W+/g, '-'), month, r.lectures);
  if ($('#mkBill')) $('#mkBill').onclick = async () => { const b = await run(() => api('/admin/bills', { method: 'POST', body: { faculty_id: ATT.faculty, month } })); toast(`Bill generated: ${money(b.total_amount)}`); location.hash = '#/bill/' + b.id; };
  wireClassForm(async (fd) => { await run(() => api('/admin/attendance', { method: 'POST', body: fd }), 'Attendance submitted'); ATT.day = fd.lecture_date; ATT.month = fd.lecture_date.slice(0, 7); A.attendance(); });
  $$('[data-clear]').forEach((b) => (b.onclick = async () => { if (!confirm('Clear this class from the attendance?')) return; await run(() => api('/admin/lectures/' + b.dataset.clear, { method: 'DELETE' }), 'Cleared'); A.attendance(); }));
};

A.lectures = async (filter = 'submitted') => {
  const c = shell('lectures');
  const rows = await api('/admin/lectures' + (filter === 'all' ? '' : '?status=' + filter));
  c.innerHTML = `<div class="page-head"><div><h2>Verify Attendance</h2><p class="muted">Classes submitted by faculty. Only verified classes go on a bill.</p></div>${filter === 'submitted' && rows.length ? '<button class="btn sm ok" id="all">Verify all shown</button>' : ''}</div>
    <div class="tabs">${['submitted', 'verified', 'rejected', 'all'].map((t) => `<button data-tab="${t}" class="${t === filter ? 'on' : ''}">${t[0].toUpperCase() + t.slice(1)}</button>`).join('')}</div>
    <div class="panel">${table(['Date', 'Time', 'Faculty', 'Subject', 'Type', '#Hours', 'Topic', 'Status', ''],
    rows.map((l) => `<tr><td>${dmy(l.lecture_date)}</td><td>${esc(l.start_time ? l.start_time + '–' + l.end_time : '')}</td><td>${esc(l.faculty_name)}</td><td>${esc(l.code)}<br><span class="muted">${esc(l.program)} ${l.semester ? 'Sem ' + esc(l.semester) : ''}</span></td>
      <td>${esc(l.type || '')}</td><td class="num">${Number(l.hours)}</td><td>${esc(l.topic || '')}</td><td>${badge(l.billed ? 'billed' : l.status)}${l.remarks ? `<br><span class="muted">${esc(l.remarks)}</span>` : ''}</td>
      <td class="actions">${l.billed ? '' : `${l.status !== 'verified' ? `<button class="btn sm ok" data-v="${l.id}">Verify</button>` : ''}${l.status !== 'rejected' ? `<button class="btn sm ghost" data-r="${l.id}">Reject</button>` : ''}`}</td></tr>`))}</div>`;
  const set = (id, status, remarks) => api('/admin/lectures/' + id, { method: 'PATCH', body: { status, remarks } });
  $$('[data-tab]').forEach((b) => (b.onclick = () => A.lectures(b.dataset.tab)));
  $$('[data-v]').forEach((b) => (b.onclick = async () => { await run(() => set(b.dataset.v, 'verified'), 'Verified'); A.lectures(filter); }));
  $$('[data-r]').forEach((b) => (b.onclick = async () => { const r = prompt('Reason for rejection'); if (r === null) return; await run(() => set(b.dataset.r, 'rejected', r), 'Rejected'); A.lectures(filter); }));
  if ($('#all')) $('#all').onclick = async () => { for (const l of rows) await set(l.id, 'verified').catch(() => {}); toast('All verified'); A.lectures(filter); };
};

const BILL_F = { month: '', q: '' };
A.bills = async () => {
  const c = shell('bills');
  const [rows, fac] = await Promise.all([api('/admin/bills'), api('/admin/faculty?status=approved')]);
  const last = new Date(); last.setDate(0);
  const months = [...new Set(rows.map((b) => b.month).filter(Boolean))].sort().reverse();
  const shown = rows.filter((b) => (!BILL_F.month || b.month === BILL_F.month) && (!BILL_F.q || (b.faculty_name + ' ' + b.faculty_uvfin + ' ' + b.id).toLowerCase().includes(BILL_F.q.toLowerCase())));
  c.innerHTML = `<div class="page-head"><div><h2>Bill Preview &amp; Generation</h2><p class="muted">Official DAVV remuneration bill (Annexure-IV) from each month's verified classes</p></div></div>
    <div class="panel"><form id="f" class="grid2"><div class="field"><label>Faculty Search</label>${fac.length ? facultyPicker(fac, '') : '<p class="muted">No approved faculty yet.</p>'}</div>
      <div><div class="field"><label>Month</label><input type="month" name="month" value="${last.toLocaleDateString('en-CA').slice(0, 7)}" max="${thisMonth()}" required></div>
      <p class="muted small">Session: <span id="sess"></span></p><button class="btn" ${fac.length ? '' : 'disabled'}>Generate &amp; Preview</button></div></form></div>
    <div class="panel"><div class="page-head" style="margin:0 0 10px"><h3 style="margin:0">Bill History</h3>
      <div class="filters"><select id="bm"><option value="">All Time</option>${months.map((m) => `<option value="${m}" ${m === BILL_F.month ? 'selected' : ''}>${esc(monthLabel(m))}</option>`).join('')}</select>
      <input type="search" id="bq" value="${esc(BILL_F.q)}" placeholder="Search generated bills…"><button class="btn sm ghost" id="bcsv">Export</button></div></div>
    ${table(['S.No.', 'Bill No.', 'Faculty', 'Month', '#Hours', '#Amount', 'Status', 'Action'],
    shown.map((b, i) => `<tr><td>${i + 1}</td><td>${b.id}</td><td><b>${esc(b.faculty_name)}</b>${b.faculty_uvfin ? `<br><span class="muted">${esc(b.faculty_uvfin)}</span>` : ''}</td><td>${esc(monthLabel(b.month))}</td>
      <td class="num">${Number(b.total_hours || 0) || ''}</td><td class="num">${money(b.total_amount)}${b.total_amount > 30000 ? '<br><span class="badge rejected">over ₹30,000</span>' : ''}</td><td>${badge(b.status)}</td>
      <td class="actions"><a class="btn sm ghost" href="#/bill/${b.id}">Preview</a>
      ${b.status === 'generated' ? `<button class="btn sm ok" data-st="approved" data-id="${b.id}">Approve</button>` : ''}
      ${b.status === 'approved' ? `<button class="btn sm ok" data-st="paid" data-id="${b.id}">Mark paid</button>` : ''}
      ${b.status !== 'paid' ? `<button class="btn sm ghost" data-del="${b.id}">Delete</button>` : ''}</td></tr>`))}</div>`;
  const f = $('#f');
  if (fac.length) {
    wirePicker(f);
    const ss = () => { $('#sess').textContent = f.month.value ? sessionOf(f.month.value + '-01') : ''; }; f.month.oninput = ss; ss();
    f.onsubmit = async (e) => { e.preventDefault(); if (!f.faculty_id.value) return toast('Select a faculty member', true);
      const r = await run(() => api('/admin/bills', { method: 'POST', body: formData(f) }));
      toast(`Bill generated: ${hrs(r.total_hours)}, ${money(r.total_amount)}${r.waiting ? ` (${r.waiting} class(es) still unverified were left out)` : ''}`);
      location.hash = '#/bill/' + r.id; };
  }
  $('#bm').onchange = (e) => { BILL_F.month = e.target.value; A.bills(); };
  $('#bq').onchange = (e) => { BILL_F.q = e.target.value; A.bills(); };
  $('#bcsv').onclick = () => downloadCSV(`bills-${DEPT}-${BILL_F.month || 'all'}.csv`, [['Bill No', 'Faculty', 'UVFIN', 'Month', 'Hours', 'Amount', 'Status', 'Generated on']]
    .concat(shown.map((b) => [b.id, b.faculty_name, b.faculty_uvfin, b.month, b.total_hours, b.total_amount, b.status, isoDay(b.created_at)])));
  $$('[data-st]').forEach((b) => (b.onclick = async () => { await run(() => api('/admin/bills/' + b.dataset.id, { method: 'PATCH', body: { status: b.dataset.st } }), 'Updated'); A.bills(); }));
  $$('[data-del]').forEach((b) => (b.onclick = async () => { if (!confirm('Delete this bill? Its classes can be billed again.')) return; await run(() => api('/admin/bills/' + b.dataset.del, { method: 'DELETE' }), 'Bill deleted'); A.bills(); }));
};

const SUM = { month: '', tds: '10' };
A.summary = async () => {
  const c = shell('summary');
  const last = new Date(); last.setDate(0);
  const month = SUM.month || last.toLocaleDateString('en-CA').slice(0, 7);
  const r = await api(`/admin/summary?month=${month}&tds=${encodeURIComponent(SUM.tds)}`);
  const tot = r.rows.reduce((t, x) => ({ hours: t.hours + x.hours, amount: t.amount + x.amount, tds: t.tds + x.tds, net: t.net + x.net }), { hours: 0, amount: 0, tds: 0, net: 0 });
  const mName = new Date(month + '-01T00:00:00').toLocaleDateString('en-IN', { month: 'long' }), yr = month.slice(0, 4);
  c.innerHTML = `<div class="page-head no-print"><div><h2>Monthly Summary Report</h2><p class="muted">Payment sheet of all bills generated for the month · Session ${esc(r.session)}</p></div>
      <div class="actions"><button class="btn sm ghost" id="csv">Export Excel (CSV)</button><button class="btn sm" id="pdf">Print / Save PDF</button></div></div>
    <form class="panel filters no-print" id="sf"><div class="field"><label>Select Month</label><input type="month" name="month" value="${month}" max="${thisMonth()}"></div>
      <div class="field"><label>TDS %</label><input type="number" name="tds" value="${esc(r.tds)}" min="0" max="30" step="0.5" style="width:90px"></div>
      <div class="field"><label>Search</label><input type="search" id="sq" placeholder="Faculty name or UVFIN…"></div><button class="btn sm">Apply Filters</button></form>
    <div class="doc summary">
      <div class="sum-head"><img src="assets/davv-logo.jpg" alt="" class="ax-logo"><div><h2>${esc(DEPTS[DEPT].name.toUpperCase())}</h2><div>DEVI AHILYA VISHWAVIDYALAYA, INDORE</div>
        <h3>Visiting Faculty Payment<br><small>MONTHLY SUMMARY</small></h3></div></div>
      <div class="sum-meta"><span><b>Month:</b> ${esc(mName)}</span><span><b>Year:</b> ${esc(yr)}</span></div>
      <div class="table-wrap"><table class="sum-table"><thead><tr><th>S.No.</th><th>UVFIN</th><th>Name of Faculty</th><th>Aadhaar No.</th><th>PAN Card No.</th><th>Month &amp; Year</th>
        <th class="num">Hours</th><th class="num">Amount (in Rs.)</th><th class="num">TDS (${esc(Number(r.tds).toFixed(2))} %)</th><th class="num">Net Amount</th></tr></thead><tbody>
        ${r.rows.length ? r.rows.map((x, i) => `<tr data-k="${esc((x.name + ' ' + x.uvfin).toLowerCase())}"><td>${i + 1}</td><td>${esc(x.uvfin)}</td><td>${esc(x.name)}</td><td>${esc(x.aadhaar)}</td><td>${esc(x.pan)}</td>
          <td>${esc(mName.slice(0, 3))}-${esc(yr)}</td><td class="num">${x.hours}</td><td class="num">${rupees(x.amount)}</td><td class="num">${rupees(x.tds)}</td><td class="num">${rupees(x.net)}</td></tr>`).join('')
          : `<tr><td colspan="10" class="empty">No bills generated for ${esc(monthLabel(month))}</td></tr>`}
        ${r.rows.length ? `<tr class="tot"><td colspan="6"><b>Total</b></td><td class="num"><b>${tot.hours}</b></td><td class="num"><b>${rupees(tot.amount)}</b></td><td class="num"><b>${rupees(tot.tds)}</b></td><td class="num"><b>${rupees(tot.net)}</b></td></tr>
          <tr><td colspan="10"><b>Net amount in words:</b> Rupees ${esc(inWords(tot.net))} Only</td></tr>` : ''}
      </tbody></table></div>
      <div class="sum-signs">${r.programs.map((p) => `<div class="sg">Program Incharge<br><small>${esc(p)}</small></div>`).join('')}</div>
      <div class="sum-signs dir"><div class="sg">Director<br><small>${esc(DEPTS[DEPT].name)}</small></div></div>
    </div>`;
  $('#sf').onsubmit = (e) => { e.preventDefault(); const fd = formData(e.target); SUM.month = fd.month; SUM.tds = fd.tds; A.summary(); };
  $('#sq').oninput = (e) => { const q = e.target.value.toLowerCase(); $$('.sum-table tbody tr[data-k]').forEach((tr) => { tr.hidden = q && !tr.dataset.k.includes(q); }); };
  $('#pdf').onclick = () => window.print();
  $('#csv').onclick = () => downloadCSV(`monthly-summary-${DEPT}-${month}.csv`, [['S.No', 'UVFIN', 'Name of Faculty', 'Aadhaar No', 'PAN Card No', 'Month & Year', 'Hours', 'Amount', `TDS (${r.tds}%)`, 'Net Amount', 'Bank', 'Account No', 'IFSC', 'Bill No', 'Bill Status']]
    .concat(r.rows.map((x, i) => [i + 1, x.uvfin, x.name, x.aadhaar, x.pan, `${mName} ${yr}`, x.hours, x.amount, x.tds, x.net, x.bank_name, x.account_no, x.ifsc, x.bill_id, x.status]))
    .concat([['', '', 'Total', '', '', '', tot.hours, tot.amount, tot.tds, tot.net]]));
};

A.password = F.password;

// ---- Program Incharge (role 'pi'): allots subjects of their programmes ----
const PI = {};
PI.dashboard = async () => {
  const c = shell('dashboard');
  const s = await api('/admin/stats');
  const card = (n, l, href) => `<a class="stat" href="${href}" style="color:inherit"><div class="n">${n}</div><div class="l">${l}</div></a>`;
  c.innerHTML = `<div class="page-head"><div><h2>Welcome ${esc(session.user.name)}</h2><p class="muted">Program Incharge · ${esc(s.programs.length ? s.programs.join(', ') : 'all programmes')} · ${esc(CONFIG.institute)}</p></div>
      <span class="badge completed">Session ${esc(s.session)}</span></div>
    <div class="stats">
      ${card(s.faculty, 'Enrolled faculty available', '#/a/appointments')}
      ${card(s.subjects, 'Subjects in your programmes', '#/a/appointments')}
      ${card(s.active_appointments, 'Active allotments', '#/a/appointments')}
      ${card(s.by_me, 'Allotted by you', '#/a/appointments')}
    </div>`;
};
PI.subjects = async () => {
  const c = shell('subjects');
  const rows = await api('/admin/subjects');
  c.innerHTML = `<div class="page-head"><div><h2>Subject List</h2><p class="muted">Subjects of your programmes. To add or remove a subject, ask the department admin.</p></div></div>
    <div class="panel"><div class="filters"><input type="search" id="sq" placeholder="Search code or name…"></div>
    <div id="st">${table(['Code', 'Subject', 'Programme', 'Semester'], rows.map((s) => `<tr data-k="${esc((s.code + ' ' + s.name + ' ' + s.program).toLowerCase())}"><td>${esc(s.code)}</td><td>${esc(s.name)}</td><td>${esc(s.program)}</td><td>${esc(s.semester || '')}</td></tr>`))}</div></div>`;
  $('#sq').oninput = () => { const q = $('#sq').value.toLowerCase(); $$('#st tbody tr').forEach((tr) => { tr.hidden = q && !tr.dataset.k.includes(q); }); };
};

// Department admin: give the Program Incharge role to a registered (approved) user of this department
A.pis = async () => {
  const c = shell('pis');
  if (!DEPT) { c.innerHTML = '<div class="empty">Choose a department first.</div>'; return; }
  const [{ pis, programs }, fac] = await Promise.all([api('/admin/pis'), api('/admin/faculty?status=approved')]);
  const cand = fac.filter((f) => !f.pi);
  const progBoxes = (sel = []) => programs.length
    ? `<div class="chips">${programs.map((p) => `<label class="chip"><input type="checkbox" name="programs" value="${esc(p)}" ${sel.includes(p) ? 'checked' : ''}> ${esc(p)}</label>`).join('')}</div><p class="muted small">Leave all unticked to allow every programme of ${esc(DEPT)}.</p>`
    : '<p class="muted small">No programmes yet – add subjects in Subject List first. Without programmes the Program Incharge can allot every subject.</p>';
  const progsOf = (form) => [...form.querySelectorAll('input[name=programs]:checked')].map((i) => i.value);
  c.innerHTML = `<div class="page-head"><div><h2>Program Incharges</h2><p class="muted">A Program Incharge first <b>registers like any user</b> (Register Now on the ${esc(DEPT)} sign-in page) and is approved in Faculty Management. Then give them the role here. They keep their own login and can allot subjects of their programmes to faculty; they cannot approve faculty, see bank details, attendance or bills.</p></div></div>
    <div class="panel"><h3>Give Program Incharge role</h3>${cand.length ? `<form id="f">
      <div class="field"><label>Registered user (name, e-mail or UVFIN) *</label>${facultyPicker(cand)}</div>
      <div class="field"><label>Programmes</label>${progBoxes()}</div><button class="btn">Give PI role</button></form>`
      : `<p class="muted">No approved users without the role. Ask the Program Incharge to register under ${esc(DEPT)}, then approve them in <a href="#/a/faculty">Faculty Management</a>.</p>`}</div>
    <div class="panel"><h3>Current Program Incharges (${pis.length})</h3>${table(['Name', 'Programmes', 'Status', 'Allotments', 'Given by', 'Actions'], pis.map((u) => `<tr>
      <td><b>${esc(u.name)}</b><br><span class="muted">${esc(u.email)}</span>${u.legacy ? '<br><span class="badge pending">separate PI login</span>' : ''}</td>
      <td>${u.programs.length ? u.programs.map(esc).join(', ') : '<span class="muted">All programmes</span>'}</td>
      <td>${u.active ? '<span class="badge approved">Active</span>' : '<span class="badge rejected">Disabled</span>'}</td><td>${u.allocations}</td>
      <td class="small">${esc(u.given_by)}${u.given_at ? '<br><span class="muted">' + d(u.given_at) + '</span>' : ''}</td>
      <td class="actions"><button class="btn sm ghost" data-edit="${u.id}">Programmes</button>
        ${u.legacy ? `<button class="btn sm ${u.active ? 'ghost' : 'ok'}" data-act="${u.id}" data-on="${u.active ? '' : '1'}">${u.active ? 'Disable' : 'Enable'}</button><button class="btn sm ghost" data-reset="${u.id}">Reset password</button>`
          : `<button class="btn sm ghost" data-rm="${u.id}">Remove role</button>`}
        <button class="btn sm danger" data-del="${u.id}">Delete</button></td></tr>`))}</div>`;
  const f = $('#f');
  if (f) {
    wirePicker(f);
    f.onsubmit = async (e) => {
      e.preventDefault();
      if (!f.faculty_id.value) return toast('Select a registered user', true);
      await run(() => api('/admin/pis/' + f.faculty_id.value, { method: 'PATCH', body: { pi: true, programs: progsOf(f) } }), 'Program Incharge role given');
      A.pis();
    };
  }
  $$('[data-edit]').forEach((b) => (b.onclick = () => {
    const u = pis.find((x) => String(x.id) === b.dataset.edit);
    const dlg = sheet('Programmes of ' + u.name, `<form id="ep">${progBoxes(u.programs)}<button class="btn">Save</button></form>`);
    $('#ep', dlg).onsubmit = async (e) => { e.preventDefault(); await run(() => api('/admin/pis/' + u.id, { method: 'PATCH', body: { programs: progsOf(e.target) } }), 'Programmes saved'); closeModal(); A.pis(); };
  }));
  $$('[data-rm]').forEach((b) => (b.onclick = async () => {
    if (!confirm('Remove the Program Incharge role? The user keeps their normal account.')) return;
    await run(() => api('/admin/pis/' + b.dataset.rm, { method: 'PATCH', body: { pi: false } }), 'Role removed'); A.pis();
  }));
  $$('[data-del]').forEach((b) => (b.onclick = async () => {
    const u = pis.find((x) => String(x.id) === b.dataset.del);
    if (!confirm(`Delete ${u.name} (${u.email}) from ${DEPT}? This cannot be undone. The login is deleted too, unless it is also used in another department. Subjects they allotted to faculty stay.`)) return;
    const r = await run(() => api('/admin/pis/' + u.id, { method: 'DELETE' }));
    toast(r.account_deleted ? 'Program Incharge deleted' : `Deleted from ${DEPT}. The login remains for other departments.`); A.pis();
  }));
  $$('[data-act]').forEach((b) => (b.onclick = async () => {
    const on = !!b.dataset.on;
    if (!on && !confirm('Disable this Program Incharge login?')) return;
    await run(() => api('/admin/pis/' + b.dataset.act, { method: 'PATCH', body: { active: on } }), on ? 'Enabled' : 'Disabled'); A.pis();
  }));
  $$('[data-reset]').forEach((b) => (b.onclick = async () => {
    if (!confirm('Reset this Program Incharge\'s password?')) return;
    const r = await run(() => api('/admin/pis/' + b.dataset.reset + '/reset-password', { method: 'POST' }));
    prompt('Temporary password – share it privately:', r.temporary_password);
  }));
};

A.admins = async () => {
  const c = shell('admins');
  if (!session.user.super) { c.innerHTML = '<div class="empty">Only the super admin can manage department admins.</div>'; return; }
  const rows = await api('/admin/admins');
  c.innerHTML = `<div class="page-head"><div><h2>Department Admins</h2><p class="muted">Each department admin sees only their own department. You (super admin) can switch department from the header.</p></div></div>
    <div class="panel"><h3>Add department admin</h3><form id="f"><div class="grid3">
      <div class="field"><label>Name *</label><input name="name" required></div>
      <div class="field"><label>E-mail *</label><input name="email" type="email" required></div>
      <div class="field"><label>Department *</label><select name="dept">${Object.entries(DEPTS).map(([k, dd]) => `<option value="${k}">${k} – ${esc(dd.name)}</option>`).join('')}</select></div>
    </div><button class="btn">Create Admin</button></form></div>
    <div class="panel">${table(['Name', 'E-mail', 'Department', ''], rows.map((u) => `<tr><td>${esc(u.name)}</td><td>${esc(u.email)}</td>
      <td>${u.super ? '<span class="badge completed">All (super admin)</span>' : esc(u.dept)}</td>
      <td class="actions">${u.super ? '' : `<button class="btn sm ghost" data-reset="${u.id}">Reset password</button><button class="btn sm danger" data-del="${u.id}">Delete</button>`}</td></tr>`))}</div>`;
  $('#f').onsubmit = async (e) => {
    e.preventDefault();
    const r = await run(() => api('/admin/admins', { method: 'POST', body: formData(e.target) }));
    prompt('Admin created. Temporary password – share it privately; they should change it after signing in:', r.temporary_password);
    A.admins();
  };
  $$('[data-del]').forEach((b) => (b.onclick = async () => {
    const u = rows.find((x) => String(x.id) === b.dataset.del);
    if (!confirm(`Delete ${u.name} (${u.email}), admin of ${u.dept}? Their login stops working at once and this cannot be undone. Department data stays.`)) return;
    await run(() => api('/admin/admins/' + u.id, { method: 'DELETE' }), 'Admin deleted'); A.admins();
  }));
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

// Printed exactly like the original system's bill: Annexure-IV (pages 1–2) + Visiting Faculty Teaching Attendance (page 3)
async function billView(id) {
  const b = await api('/bills/' + id);
  docShell('bills', billHTML(b));
}
function billHTML(b) {
  const dep = DEPTS[b.dept] ? `${DEPTS[b.dept].name} (${b.dept})` : esc(b.dept || '');
  const month = b.month || String(b.period_from).slice(0, 7);
  const mon = new Date(month + '-01T00:00:00');
  const monthName = mon.toLocaleDateString('en-IN', { month: 'long' }), year = mon.getFullYear();
  const session2 = b.session || sessionOf(month + '-01');
  const today = new Date().toLocaleDateString('en-GB');
  // one row per programme / semester / subject / rate (sections together, as in the original)
  const groups = [];
  b.items.forEach((it) => {
    const key = [it.program, it.semester, it.code, it.rate].join('|');
    let g = groups.find((x) => x.key === key);
    if (!g) { g = { key, code: it.code, name: it.subject_name, program: it.program, semester: it.semester, rate: it.rate, per: it.per, items: [], hrs: 0, amt: 0 }; groups.push(g); }
    g.items.push(it); g.hrs += Number(it.hours || 0); g.amt += Number(it.amount || 0);
  });
  const totalHrs = groups.reduce((t, g) => t + g.hrs, 0);
  const uv = String(b.uvfin || '').toUpperCase().split('');
  const boxes = Array.from({ length: Math.max(15, uv.length) }, (_, i) => `<span>${esc(uv[i] || '')}</span>`).join('');
  const ln = (v, cls = '') => `<span class="vb-ln ${cls}">${v === '' || v == null ? '&nbsp;' : esc(v)}</span>`;
  const head = (annex) => `<div class="vb-head"><img src="assets/davv-logo.jpg" alt="DAVV logo" class="vb-logo"><div class="vb-titles">
      ${annex ? '<div class="vb-annex">ANNEXURE -IV</div>' : ''}<div class="vb-uni">DEVI AHILYA VISHWAVIDYALAYA, INDORE</div>
      <div>Department/School/Centre</div><div class="vb-dept">${esc(dep)}</div></div></div>`;
  const hr = (h) => `${dmy(h.lecture_date)} (${Number(h.hours)} Hrs)`;
  return `
    ${b.total_amount > 30000 ? '<div class="ax-warn no-print">⚠ Total exceeds the Rs 30,000 monthly limit. Check before submitting.</div>' : ''}
    <div class="vb">
      ${head(true)}
      <div class="vb-row sp"><span>Page No. of Attendance Register ${ln('', 'w140')}</span><span>S.No. ${ln('', 'w140')}</span></div>
      <div class="vb-title">Bill For Claiming Remuneration/Honorarium for Visiting Faculty</div>
      <div class="vb-uvfin"><span class="cap">UVFIN (Unified Visiting Faculty ID No.)</span><span class="vb-boxes">${boxes}</span></div>
      <div class="vb-row"><span class="lbl">Name</span>${ln(fullName(b), 'grow')}</div>
      <div class="vb-row"><span class="lbl">Address</span>${ln(b.address, 'grow')}</div>
      <div class="vb-row end"><span class="lbl">Mob No.</span>${ln(b.phone, 'w340')}<span class="gap">Qualification</span>${ln(b.qualification, 'grow')}</div>
      <div class="vb-row end"><span class="lbl">Month</span>${ln(monthName, 'w100 c')}<span>Year</span>${ln(year, 'w80 c')}<span class="two">Date of<br>Submission</span>${ln(today, 'w125 c')}
        <span>Theory/Practical</span>${ln(totalHrs, 'w70 c')}<span class="two">per<br>week</span></div>
      <table class="vb-table"><thead><tr><th>Program</th><th>Semester</th><th>Subject</th><th>Dates with<br>Duration (Hrs.)</th><th>Total<br>Hrs.</th><th>Rate</th><th>Amount</th></tr></thead><tbody>
        ${groups.map((g) => `<tr><td>${esc(g.program)}</td><td>${g.semester ? 'Semester ' + esc(g.semester) : ''}</td><td>${esc(g.name)} (${esc(g.code)})</td>
          <td class="dates">${g.items.map(hr).join('<br>')}</td><td>${g.hrs}</td><td>${rupees(g.rate)}</td><td>${rupees(g.amt)}</td></tr>`).join('')}
        ${groups.length ? '' : '<tr><td colspan="7" class="vb-none">No verified classes in this month</td></tr>'}
      </tbody></table>
      <div class="vb-small">*Total amount should not exceed the maximum limit of remuneration for a month.</div>
      <div class="vb-row end vb-tot"><span class="lbl big">Total Hours</span>${ln(totalHrs, 'w80 c')}<span class="big">Total Amount</span>${ln(rupees(b.total_amount), 'w120 c')}
        <span class="muted2">(Amount in Words</span><span class="vb-ln w200 c words">${esc(inWords(b.total_amount) + ' Rupees Only')}</span><span>)</span></div>
      <div class="vb-note"><div class="u">Note:</div>
        <div>A. Rate of Remuneration will be as per university rules.</div><div>B. Faculty members are requested to complete all the above entries.</div>
        <div>C. Rates to be verified as per visiting faculty attendance register and signed by authorized person.</div><div>D. Fill this form for theory/practical classes for every month.</div>
        <div>E. Faculty should not be paid excess amount of Rs 30,000/- PM from D.A.V.V.</div><div>F. Verified visiting faculty Teaching attendance details should be attached with this bill.</div></div>
      <div class="vb-title plain">UNDERTAKING</div>
      <p class="vb-under">I was directed and permitted by the Head to engage the above Classes. For this I have submitted this bill. I therefore, request you to deduct <span class="vb-ln w50 c">${b.tds_percent !== '' && b.tds_percent != null ? esc(b.tds_percent) : '&nbsp;'}</span>% against Income Tax Returns from my payment. Further, I certify that total amount received per month doesn't exceed the maximum permissible limit of remuneration of any amount paid by D.A.V.V. which is Rs. 30,000/- at present.</p>
    </div>

    <div class="vb">
      <div class="vb-p2">
        <div class="vb-left">
          <div class="vb-bank">
            <div>Pan Card No. ${ln(b.pan, 'w140')}</div><div>A/c No. ${ln(b.account_no, 'w160')}</div>
            <div>Bank Name ${ln(b.bank_name, 'w150')}</div>
            <div>IFSC Code ${ln(b.ifsc, 'w140')}</div><div>Aadhaar No. ${ln(b.aadhaar, 'w140')}</div>
          </div>
          <div class="vb-recv"><div>Date : ${esc(today)}</div><div>Received Payments of Rs. <u>${rupees(b.total_amount)}</u></div><div>Cheque No. ${ln('', 'w90')}</div></div>
        </div>
        <div class="vb-right">
          <div class="sg">Name &amp; Signature of Visiting Faculty</div><div class="sg">Name &amp; Signature of Batch Mentor</div>
          <div class="sg">Verified by Coordinator (Name &amp; Signature)</div><div class="sg">Signature Director/Head (Name &amp; Seal)</div>
        </div>
      </div>
    </div>

    <div class="vb">
      <div class="vb-uvfin top"><span class="cap">UVFIN</span><span class="vb-boxes">${boxes}</span></div>
      ${head(false)}
      <div class="vb-title">VISITING FACULTY TEACHING ATTENDANCE</div>
      <table class="vb-info"><tr><td>Name: ${esc(fullName(b))}</td><td>Designation : Visiting Faculty</td></tr>
        <tr><td>Month and Year : ${esc(monthName)} ${year}</td><td>Session : ${esc(session2)}</td></tr></table>
      <table class="vb-table att"><thead><tr><th>Date</th><th>Subject Code</th><th class="l">Subject Name</th><th>Theory /<br>Practice</th><th>Hours</th></tr></thead><tbody>
        ${b.items.map((it) => `<tr><td>${dmy(it.lecture_date)}</td><td>${esc(it.code)}</td><td class="l">${esc(it.subject_name)}</td><td>${esc(it.type || '')}</td><td>${Number(it.hours)}</td></tr>`).join('')}
      </tbody></table>
      <div class="vb-signs3"><span>Name &amp; Sign. of Visiting Faculty</span><span>Name &amp; Sign. of Program Incharge</span><span>Name &amp; Sign. of Batch Mentor</span></div>
      <div class="vb-signs3 dir"><span>Name &amp; Sign. of Director</span></div>
    </div>`;
}

async function letterView(id) {
  const a = await api('/appointments/' + id);
  docShell('appointments', `<h2>${esc(CONFIG.institute)}</h2><div class="inst">${esc(CONFIG.address)}</div>
    <p style="display:flex;justify-content:space-between"><span><b>No.</b> ${esc(a.letter_no)}</span><span><b>Date</b> ${d(a.created_at)}</span></p>
    <p>To,<br><b>${esc(a.faculty_name)}</b><br>${esc(a.faculty_email)}</p>
    <p><b>Subject: Allocation of subject as Visiting Faculty – Session ${esc(a.session)}</b></p>
    <p>Dear ${esc(a.faculty_name)},</p>
    <p>You are hereby allotted the following subject as Visiting Faculty at ${esc(CONFIG.institute)} for the session <b>${esc(a.session)}</b>:</p>
    <table><tr><td>Subject</td><td>${esc(a.code)} – ${esc(a.subject_name)}</td></tr><tr><td>Programme / Semester / Section</td><td>${esc(a.program)} ${a.semester ? 'Semester ' + esc(a.semester) : ''}${a.section ? ', Section ' + esc(a.section) : ''}</td></tr>
      <tr><td>Type</td><td>${esc(a.type)}</td></tr>
      <tr><td>Honorarium</td><td>${a.rate_per_hour ? '₹ ' + rupees(a.rate_per_hour) + ' per hour' : money(a.rate_per_lecture) + ' per lecture'}</td></tr>${a.max_lectures ? `<tr><td>Maximum classes</td><td>${a.max_lectures}</td></tr>` : ''}</table>
    <p>The honorarium will be paid on the basis of classes verified by the institute, subject to the university limit of Rs 30,000 per month. This engagement is purely temporary and does not confer any right to regular appointment.</p>
    <div class="sign"><div></div><div style="text-align:center">Director<br>${esc(CONFIG.instituteShort)}</div></div>`);
}

// ===== router =====
async function route() {
  const parts = (location.hash.replace(/^#\/?/, '') || '').split('/');
  const [p0, p1] = parts;
  window.scrollTo(0, 0);
  document.body.classList.toggle('is-landing', !p0);
  document.body.classList.toggle('in-app', !!session && ['a', 'f', 'bill', 'letter'].includes(p0));
  closeModal();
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
    if (p0 === 'a' && role() === 'admin' && A[p1]) return await A[p1]();
    if (p0 === 'a' && isPI() && PI_PAGES.includes(p1) && A[p1]) return await A[p1]();
    if (p0 === 'f' && isStaffAcct() && !['dashboard', 'password'].includes(p1)) { location.hash = '#/f/dashboard'; return; }
    if (p0 === 'f' && role() === 'faculty' && F[p1]) return await F[p1]();
    location.hash = home();
  } catch (e) {
    const c = $('#c'); if (c) c.innerHTML = `<div class="empty">${esc(e.message)}</div>`; else toast(e.message, true);
  }
}
window.addEventListener('hashchange', route);
route();
