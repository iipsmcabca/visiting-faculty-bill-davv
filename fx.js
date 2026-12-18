// Background particles + cursor glow (same effect as the MCA Dept Online System page)
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fine = matchMedia('(pointer: fine)').matches;
  const canvas = document.getElementById('particle-canvas');
  const glow = document.querySelector('.cursor-glow');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  let w = 0, h = 0, dpr = 1, ps = [];

  function resize() {
    dpr = Math.min(devicePixelRatio || 1, 2);
    w = innerWidth; h = innerHeight;
    canvas.width = w * dpr; canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.min(55, Math.max(22, Math.floor(w / 26)));
    ps = Array.from({ length: n }, () => ({
      x: Math.random() * w, y: Math.random() * h,
      vx: (Math.random() - .5) * .24, vy: (Math.random() - .5) * .24,
      r: Math.random() * 2 + .7,
    }));
  }
  function draw() {
    ctx.clearRect(0, 0, w, h);
    ps.forEach((p, i) => {
      if (!reduce) {
        p.x += p.vx; p.y += p.vy;
        if (p.x < -10 || p.x > w + 10) p.vx *= -1;
        if (p.y < -10 || p.y > h + 10) p.vy *= -1;
      }
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.2832);
      ctx.fillStyle = 'rgba(234,88,12,.34)'; ctx.fill();
      for (let j = i + 1; j < ps.length; j++) {
        const q = ps[j], d = Math.hypot(p.x - q.x, p.y - q.y);
        if (d < 115) {
          ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y);
          ctx.strokeStyle = `rgba(249,115,22,${(1 - d / 115) * .12})`; ctx.stroke();
        }
      }
    });
    if (!reduce && !document.hidden) requestAnimationFrame(draw);
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !reduce) requestAnimationFrame(draw); });

  if (fine && !reduce && glow) {
    addEventListener('pointermove', (e) => { glow.style.left = e.clientX + 'px'; glow.style.top = e.clientY + 'px'; }, { passive: true });
  } else if (glow) glow.style.display = 'none';

  const y = document.getElementById('year');
  if (y) y.textContent = new Date().getFullYear();
  resize(); draw();
  addEventListener('resize', resize, { passive: true });
})();
