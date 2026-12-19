(async () => {
  const box = document.getElementById('code'), btn = document.getElementById('copy'), st = document.getElementById('status');
  try {
    const r = await fetch('../apps-script/Code.gs?v=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    box.value = await r.text();
    st.textContent = box.value.split('\n').length + ' lines ready';
    btn.disabled = false;
  } catch (e) { st.textContent = 'Could not load the code: ' + e.message; }
  btn.onclick = async () => {
    try { await navigator.clipboard.writeText(box.value); }
    catch (e) { box.focus(); box.select(); document.execCommand('copy'); }
    st.textContent = 'Copied ✓ – now paste it into Code.gs';
  };
})();
