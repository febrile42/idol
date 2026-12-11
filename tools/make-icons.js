// Draws the app icons procedurally (no image assets) and writes them to deploy/public/. Run: NODE_PATH=... node tools/make-icons.js
const path = require('path'); const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  const png = (size, maskable) => p.evaluate(([size, maskable]) => {
    const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'); const S = size, cx = S / 2, cy = S / 2;
    // backdrop: the workbench at night. A maskable icon bleeds to the edge; the plain one has rounded corners.
    const bg = g.createRadialGradient(cx, cy * 0.86, S * 0.05, cx, cy, S * 0.75); bg.addColorStop(0, '#2a1d10'); bg.addColorStop(0.6, '#150e08'); bg.addColorStop(1, '#0a0705');
    g.fillStyle = bg;
    if (maskable) g.fillRect(0, 0, S, S); else { const r = S * 0.22; g.beginPath(); g.moveTo(r, 0); g.arcTo(S, 0, S, S, r); g.arcTo(S, S, 0, S, r); g.arcTo(0, S, 0, 0, r); g.arcTo(0, 0, S, 0, r); g.closePath(); g.fill(); g.clip(); }
    const R = S * (maskable ? 0.27 : 0.34);                       // maskable art stays inside the central safe zone
    // faint engraved ring
    g.strokeStyle = 'rgba(217,164,65,0.16)'; g.lineWidth = S * 0.006; g.beginPath(); g.arc(cx, cy, R * 1.36, 0, Math.PI * 2); g.stroke();
    // gear body with trapezoid teeth
    const teeth = 12, ro = R, ri = R * 0.80; g.save(); g.translate(cx, cy); g.rotate(-Math.PI / 12);
    g.shadowColor = 'rgba(0,0,0,0.6)'; g.shadowBlur = S * 0.04; g.shadowOffsetY = S * 0.015;
    g.beginPath();
    for (let i = 0; i < teeth; i++) { const a = i / teeth * Math.PI * 2, w = Math.PI / teeth;
      const pts = [[ri, a - w * 0.62], [ro, a - w * 0.34], [ro, a + w * 0.34], [ri, a + w * 0.62]];
      pts.forEach(([r, t], k) => { const x = Math.cos(t) * r, y = Math.sin(t) * r; (i === 0 && k === 0) ? g.moveTo(x, y) : g.lineTo(x, y); });
      const a2 = (i + 1) / teeth * Math.PI * 2 - w * 0.62; g.arc(0, 0, ri, a + w * 0.62, a2); }
    g.closePath();
    const brass = g.createLinearGradient(-R, -R, R, R); brass.addColorStop(0, '#fbe7a6'); brass.addColorStop(0.35, '#e0ad4a'); brass.addColorStop(0.7, '#a8752a'); brass.addColorStop(1, '#6e4612');
    g.fillStyle = brass; g.fill(); g.shadowColor = 'transparent';
    g.lineWidth = S * 0.008; g.strokeStyle = 'rgba(60,36,8,0.85)'; g.stroke();
    // inner bevel ring
    g.beginPath(); g.arc(0, 0, ri * 0.86, 0, Math.PI * 2); g.lineWidth = S * 0.012; g.strokeStyle = 'rgba(255,240,196,0.55)'; g.stroke();
    // five spoke cut-outs
    g.fillStyle = '#120c07';
    for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2 + 0.3; g.beginPath(); g.arc(0, 0, ri * 0.74, a - 0.42, a + 0.42); g.arc(0, 0, ri * 0.36, a + 0.36, a - 0.36, true); g.closePath(); g.fill(); g.lineWidth = S * 0.005; g.strokeStyle = 'rgba(60,36,8,0.9)'; g.stroke(); }
    // hub and jewel
    const hub = g.createRadialGradient(-ri * 0.08, -ri * 0.1, 0, 0, 0, ri * 0.3); hub.addColorStop(0, '#fff2c4'); hub.addColorStop(1, '#b78330');
    g.beginPath(); g.arc(0, 0, ri * 0.28, 0, Math.PI * 2); g.fillStyle = hub; g.fill(); g.lineWidth = S * 0.006; g.strokeStyle = 'rgba(60,36,8,0.85)'; g.stroke();
    const jewel = g.createRadialGradient(-ri * 0.04, -ri * 0.05, 0, 0, 0, ri * 0.13); jewel.addColorStop(0, '#ff9aa6'); jewel.addColorStop(0.5, '#c8283c'); jewel.addColorStop(1, '#5c0c18');
    g.beginPath(); g.arc(0, 0, ri * 0.12, 0, Math.PI * 2); g.fillStyle = jewel; g.fill();
    g.restore();
    // specular sweep, fixed in screen space
    g.save(); g.globalCompositeOperation = 'lighter'; const sw = g.createLinearGradient(cx - R, cy - R, cx + R * 0.2, cy + R * 0.2); sw.addColorStop(0, 'rgba(255,246,214,0.28)'); sw.addColorStop(0.5, 'rgba(255,246,214,0)');
    g.fillStyle = sw; g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.fill(); g.restore();
    return c.toDataURL('image/png').split(',')[1];
  }, [size, maskable]);
  const fs = require('fs'); const out = path.join(__dirname, '..', 'deploy', 'public');
  for (const [name, size, m] of [['icon-192.png', 192, false], ['icon-512.png', 512, false], ['icon-maskable-512.png', 512, true], ['apple-touch-icon.png', 180, true]]) {
    fs.writeFileSync(path.join(out, name), Buffer.from(await png(size, m), 'base64')); console.log('wrote', name);
  }
  await b.close();
})();
