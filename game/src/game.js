"use strict";
/* RAINBOW RIDGE KART GP — a painterly animal kart racer.
   Eight expressive racers, a curved mountain track with a waterfall,
   item boxes, drift boost, shields, stars and bananas. Fully offline.
   Shot mode: ?shot=cover|play|mech|victory&seed=7 renders one exact frame. */
const W = 1280, H = 720;
const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
canvas.width = W; canvas.height = H;
const params = new URLSearchParams(location.search);
const SHOT = params.get("shot");
const SEED = parseInt(params.get("seed") || "7", 10) || 7;

/* ---------- deterministic rng + math helpers ---------- */
let _s = SEED * 2654435761 >>> 0;
function srand(seed) { _s = (seed * 2654435761) >>> 0 || 1; }
function rnd() { _s ^= _s << 13; _s ^= _s >>> 17; _s ^= _s << 5; _s >>>= 0; return _s / 4294967296; }
function rr(a, b) { return a + rnd() * (b - a); }
function pick(arr) { return arr[Math.floor(rnd() * arr.length) % arr.length]; }
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const TAU = Math.PI * 2;
function shade(hex, f) { // f<1 darken, f>1 lighten
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  if (f <= 1) { r *= f; g *= f; b *= f; }
  else { const t = f - 1; r += (255 - r) * t; g += (255 - g) * t; b += (255 - b) * t; }
  return "rgb(" + (r | 0) + "," + (g | 0) + "," + (b | 0) + ")";
}
function vgrad(x, y0, y1, stops) {
  const g = ctx.createLinearGradient(x, y0, x, y1);
  for (const [t, c] of stops) g.addColorStop(t, c);
  return g;
}
function rgrad(x, y, r0, r1, stops) {
  const g = ctx.createRadialGradient(x, y, r0, x, y, r1);
  for (const [t, c] of stops) g.addColorStop(t, c);
  return g;
}
function rrPath(x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function ell(x, y, rx, ry, rot) {
  ctx.beginPath(); ctx.ellipse(x, y, Math.abs(rx), Math.abs(ry), rot || 0, 0, TAU);
}
function circ(x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); }
function poly(pts) {
  ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
}
const INK = "#14213d";
function ink(w) { ctx.strokeStyle = INK; ctx.lineWidth = w; ctx.lineJoin = "round"; ctx.lineCap = "round"; ctx.stroke(); }
function text(str, x, y, size, color, align, weight, strokeW) {
  ctx.font = (weight || 900) + " " + size + "px 'Trebuchet MS','Segoe UI',Verdana,sans-serif";
  ctx.textAlign = align || "center"; ctx.textBaseline = "middle";
  if (strokeW) { ctx.strokeStyle = INK; ctx.lineWidth = strokeW; ctx.lineJoin = "round"; ctx.strokeText(str, x, y); }
  ctx.fillStyle = color; ctx.fillText(str, x, y);
}
function pill(x, y, w, h, fill, r) {
  rrPath(x, y, w, h, r === undefined ? h / 2 : r);
  ctx.fillStyle = fill; ctx.fill(); ink(4);
}

/* ---------- the eight racers ---------- */
const RACERS = [
  { id: "fox",     name: "FOXY",   species: "fox",     fur: "#f2762e", furD: "#c2511a", cream: "#fff3e0", suit: "#0e7fd9", kart: "#e63946", kartD: "#a41623", num: 1 },
  { id: "panda",   name: "PANDA",  species: "panda",   fur: "#fdfdfd", furD: "#d9dee6", cream: "#ffffff", suit: "#12b76a", kart: "#12b76a", kartD: "#067647", num: 2 },
  { id: "frog",    name: "RIBBIT", species: "frog",    fur: "#3ecf4e", furD: "#1f9d3a", cream: "#eaffb0", suit: "#f59e0b", kart: "#ffb703", kartD: "#d97706", num: 3 },
  { id: "cat",     name: "MISO",   species: "cat",     fur: "#ffb3c7", furD: "#f27ba0", cream: "#fff0f5", suit: "#7c3aed", kart: "#9d4edd", kartD: "#5a189a", num: 4 },
  { id: "bear",    name: "BRUNO",  species: "bear",    fur: "#a9744f", furD: "#7c4f30", cream: "#f3ddc2", suit: "#e63946", kart: "#4361ee", kartD: "#2b3a9e", num: 5 },
  { id: "penguin", name: "PIP",    species: "penguin", fur: "#2b3a67", furD: "#18244a", cream: "#ffffff", suit: "#06b6d4", kart: "#00b4d8", kartD: "#0077b6", num: 6 },
  { id: "owl",     name: "PROF",   species: "owl",     fur: "#8b5e3c", furD: "#5f3d22", cream: "#f7e3c3", suit: "#f43f5e", kart: "#fb8500", kartD: "#c2511a", num: 7 },
  { id: "rabbit",  name: "LUNA",   species: "rabbit",  fur: "#cfc4f5", furD: "#9d8ce8", cream: "#ffffff", suit: "#ec4899", kart: "#ff5d8f", kartD: "#c2185b", num: 8 },
];
const byId = id => RACERS.find(r => r.id === id);

/* ---------- painterly environment layers ---------- */
function drawSky(sunX, sunY, warm) {
  ctx.fillStyle = vgrad(0, 0, H, warm
    ? [[0, "#4db2ff"], [0.45, "#96e0ff"], [0.75, "#e2faff"], [1, "#fff6d8"]]
    : [[0, "#3db3ff"], [0.45, "#8addff"], [0.78, "#d9f8ff"], [1, "#f2ffec"]]);
  ctx.fillRect(0, 0, W, H);
  // sun with halo + rays
  const halo = rgrad(sunX, sunY, 10, 230, [[0, "rgba(255,244,170,0.95)"], [0.35, "rgba(255,230,130,0.45)"], [1, "rgba(255,230,130,0)"]]);
  ctx.fillStyle = halo; circ(sunX, sunY, 230); ctx.fill();
  ctx.save(); ctx.translate(sunX, sunY); ctx.rotate(0.35);
  ctx.fillStyle = "rgba(255,236,150,0.5)";
  for (let i = 0; i < 12; i++) { ctx.rotate(TAU / 12); poly([[0, -14], [150, 0], [0, 14]]); ctx.fill(); }
  ctx.restore();
  ctx.fillStyle = rgrad(sunX - 14, sunY - 14, 6, 62, [[0, "#fffbe0"], [0.7, "#ffe45e"], [1, "#ffb703"]]);
  circ(sunX, sunY, 54); ctx.fill(); ink(4);
}
function cloud(x, y, s, tint) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  ctx.fillStyle = "rgba(120,180,230,0.35)";
  ell(4, 16, 74, 24); ctx.fill();
  const g = vgrad(0, -46, 30, [[0, "#ffffff"], [0.65, tint || "#eef8ff"], [1, "#cfeaff"]]);
  ctx.fillStyle = g;
  ell(0, 4, 78, 27); ctx.fill();
  ell(-42, -8, 44, 30); ctx.fill();
  ell(6, -24, 52, 38); ctx.fill();
  ell(50, -6, 42, 28); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.9)";
  ell(-8, -34, 34, 16); ctx.fill();
  ctx.restore();
}
function balloon(x, y, s, c1, c2) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  ctx.strokeStyle = "rgba(20,33,61,0.65)"; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(-17, 34); ctx.lineTo(-9, 58); ctx.moveTo(17, 34); ctx.lineTo(9, 58); ctx.stroke();
  for (let i = -2; i <= 2; i++) {
    ctx.fillStyle = i % 2 === 0 ? c1 : c2;
    ctx.beginPath();
    ctx.ellipse(0, 0, 44, 50, 0, Math.PI * (0.5 + i * 0.2), Math.PI * (0.5 + (i + 1) * 0.2));
    ctx.lineTo(0, 44); ctx.closePath(); ctx.fill();
  }
  ell(0, 0, 44, 50); ink(3.4);
  ctx.fillStyle = "rgba(255,255,255,0.55)"; ell(-17, -20, 11, 20, -0.4); ctx.fill();
  rrPath(-13, 56, 26, 20, 4); ctx.fillStyle = "#a9744f"; ctx.fill(); ink(3);
  ctx.fillStyle = "#7c4f30"; ctx.fillRect(-13, 63, 26, 4);
  ctx.restore();
}
function birds(x, y, n, s) {
  ctx.strokeStyle = "rgba(20,50,90,0.8)"; ctx.lineWidth = 3 * s; ctx.lineCap = "round";
  for (let i = 0; i < n; i++) {
    const bx = x + i * 46 * s + (i % 2) * 14, by = y + (i % 3) * 17 * s, w = 15 * s;
    ctx.beginPath();
    ctx.moveTo(bx - w, by); ctx.quadraticCurveTo(bx - w / 2, by - w * 0.75, bx, by);
    ctx.quadraticCurveTo(bx + w / 2, by - w * 0.75, bx + w, by);
    ctx.stroke();
  }
}
function rainbowArc(cx, cy, r, alpha) {
  const cols = ["#ff3b30", "#ff9500", "#ffd60a", "#34c759", "#0a84ff", "#bf5af2"];
  ctx.save(); ctx.globalAlpha = alpha === undefined ? 0.92 : alpha;
  cols.forEach((c, i) => {
    ctx.beginPath(); ctx.arc(cx, cy, r - i * 17, Math.PI, TAU);
    ctx.strokeStyle = c; ctx.lineWidth = 17; ctx.stroke();
  });
  ctx.restore();
}
function mountains(baseY, seed, tone) {
  srand(seed);
  const peaks = [];
  let x = -80;
  while (x < W + 120) { const w = rr(230, 400); peaks.push([x, w, rr(150, 300)]); x += w * rr(0.55, 0.8); }
  for (const [px, pw, ph] of peaks) {
    const topX = px + pw / 2, topY = baseY - ph;
    // lit face + shadow face
    poly([[px, baseY], [topX, topY], [topX + pw * 0.08, baseY]]);
    ctx.fillStyle = vgrad(0, topY, baseY, [[0, tone[0]], [1, tone[1]]]); ctx.fill();
    poly([[topX, topY], [px + pw, baseY], [topX + pw * 0.08, baseY]]);
    ctx.fillStyle = vgrad(0, topY, baseY, [[0, tone[2]], [1, tone[3]]]); ctx.fill();
    // snow cap with drips
    ctx.fillStyle = "#ffffff";
    ctx.beginPath(); ctx.moveTo(topX - pw * 0.16, topY + ph * 0.3);
    ctx.lineTo(topX, topY); ctx.lineTo(topX + pw * 0.17, topY + ph * 0.32);
    ctx.lineTo(topX + pw * 0.07, topY + ph * 0.24); ctx.lineTo(topX + pw * 0.01, topY + ph * 0.38);
    ctx.lineTo(topX - pw * 0.06, topY + ph * 0.25); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "rgba(190,225,255,0.8)";
    poly([[topX, topY], [topX + pw * 0.17, topY + ph * 0.32], [topX + pw * 0.01, topY + ph * 0.38]]); ctx.fill();
  }
}
function pine(x, y, s, tone) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  ctx.fillStyle = "#6b4226"; ctx.fillRect(-4, -16, 8, 18);
  const greens = tone || ["#1b7a43", "#22a355", "#2fbf71"];
  for (let i = 0; i < 3; i++) {
    const w = 46 - i * 11, ty = -14 - i * 30;
    poly([[-w / 2, ty], [0, ty - 44], [w / 2, ty]]);
    ctx.fillStyle = vgrad(0, ty - 44, ty, [[0, greens[2]], [1, greens[0]]]); ctx.fill();
    poly([[0, ty - 44], [w / 2, ty], [0, ty]]);
    ctx.fillStyle = "rgba(0,60,30,0.28)"; ctx.fill();
  }
  ctx.restore();
}
function pineForest(y, seed, sMin, sMax, x0, x1) {
  srand(seed);
  for (let x = x0; x < x1; x += rr(26, 52)) pine(x, y + rr(-6, 10), rr(sMin, sMax));
}
function leafTree(x, y, s, hue) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  ctx.strokeStyle = "#6b4226"; ctx.lineWidth = 11; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(-4, -46, 2, -84); ctx.stroke();
  ctx.lineWidth = 7;
  ctx.beginPath(); ctx.moveTo(0, -52); ctx.quadraticCurveTo(-30, -70, -44, -96);
  ctx.moveTo(1, -62); ctx.quadraticCurveTo(28, -78, 42, -100); ctx.stroke();
  const blobs = [[-46, -104, 38], [44, -108, 40], [0, -138, 50], [-22, -118, 42], [24, -122, 44]];
  for (const [bx, by, br] of blobs) {
    ctx.fillStyle = rgrad(bx - br * 0.35, by - br * 0.4, 4, br * 1.25,
      [[0, hue[2]], [0.55, hue[1]], [1, hue[0]]]);
    circ(bx, by, br); ctx.fill();
  }
  srand((x * 7 + y) | 0);
  ctx.fillStyle = "rgba(255,255,220,0.5)";
  for (let i = 0; i < 14; i++) { circ(rr(-58, 58), rr(-168, -84), rr(2.5, 5)); ctx.fill(); }
  ctx.restore();
}
function waterfall(x, y, w, h) {
  // cliff
  poly([[x - w * 0.75, y + h], [x - w * 0.4, y - 30], [x + w * 0.45, y - 44], [x + w * 0.85, y + h]]);
  ctx.fillStyle = vgrad(0, y - 44, y + h, [[0, "#9aa7bd"], [0.5, "#71809c"], [1, "#4c5a75"]]); ctx.fill(); ink(3.5);
  ctx.strokeStyle = "rgba(30,45,75,0.4)"; ctx.lineWidth = 3;
  for (let i = 0; i < 5; i++) {
    ctx.beginPath(); ctx.moveTo(x - w * 0.5 + i * w * 0.24, y + 6 + (i % 2) * 22);
    ctx.lineTo(x - w * 0.38 + i * w * 0.24, y + h * 0.72); ctx.stroke();
  }
  // falling water with streaks
  const g = vgrad(0, y, y + h, [[0, "#bff1ff"], [0.5, "#4fc9f7"], [1, "#e8fbff"]]);
  rrPath(x - w / 2, y - 26, w, h + 26, w / 2); ctx.fillStyle = g; ctx.fill();
  ctx.save(); rrPath(x - w / 2, y - 26, w, h + 26, w / 2); ctx.clip();
  srand(99);
  for (let i = 0; i < 26; i++) {
    ctx.strokeStyle = i % 3 ? "rgba(255,255,255,0.75)" : "rgba(20,140,220,0.5)";
    ctx.lineWidth = rr(2.5, 6);
    const sx = x + rr(-w / 2 + 4, w / 2 - 4), sy = y + rr(-20, h * 0.5);
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + rr(-3, 3), sy + rr(40, 110)); ctx.stroke();
  }
  ctx.restore();
  // foam + pool
  ctx.fillStyle = "rgba(255,255,255,0.95)";
  for (let i = 0; i < 7; i++) { ell(x - w / 2 + i * w / 6, y + h + 2, w * 0.16, 11); ctx.fill(); }
  ell(x, y + h + 20, w * 1.05, 24);
  ctx.fillStyle = rgrad(x, y + h + 14, 6, w * 1.1, [[0, "#aef3ff"], [1, "#1d9bf0"]]); ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.8)"; ctx.lineWidth = 3;
  ell(x, y + h + 20, w * 0.62, 13); ctx.stroke();
}
function grandstand(x, y, w, h, seed, banner) {
  srand(seed);
  // roof
  poly([[x - 14, y], [x + w + 14, y], [x + w - 26, y - 44], [x + 26, y - 44]]);
  ctx.fillStyle = vgrad(0, y - 44, y, [[0, "#ff5d73"], [1, "#d81b45"]]); ctx.fill(); ink(4);
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  for (let i = 0; i < 9; i++) ctx.fillRect(x + 8 + i * (w - 16) / 9, y - 40, (w - 16) / 18, 36);
  // stands body
  rrPath(x, y, w, h, 8); ctx.fillStyle = vgrad(0, y, y + h, [[0, "#33415e"], [1, "#1c2740"]]); ctx.fill(); ink(4);
  const crowdCols = ["#ffd60a", "#ff5d8f", "#4cc9f0", "#80ed99", "#ff9500", "#c77dff", "#ffffff", "#ff3b30"];
  const rows = Math.max(3, Math.floor(h / 21));
  for (let rI = 0; rI < rows; rI++) {
    const cy = y + 16 + rI * (h - 26) / rows;
    for (let cx = x + 13; cx < x + w - 8; cx += 17) {
      const jx = cx + rr(-3, 3), jy = cy + rr(-3, 3);
      ctx.fillStyle = pick(crowdCols); circ(jx, jy + 5, 6.4); ctx.fill();
      ctx.fillStyle = pick(["#ffd9b3", "#f2b98a", "#c68863", "#8d5a3b"]);
      circ(jx, jy - 3, 4.6); ctx.fill();
      if (rnd() < 0.16) { ctx.strokeStyle = "#fff"; ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.moveTo(jx, jy + 2); ctx.lineTo(jx + rr(-9, 9), jy - 13); ctx.stroke(); }
    }
  }
  if (banner) {
    pill(x + w / 2 - 118, y + h - 4, 236, 34, "#ffd60a");
    text(banner, x + w / 2, y + h + 14, 21, INK);
  }
}
function grassBand(y0, seed) {
  ctx.fillStyle = vgrad(0, y0, H, [[0, "#7ded57"], [0.4, "#43cf5e"], [1, "#1da354"]]);
  ctx.fillRect(0, y0, W, H - y0);
  srand(seed);
  for (let i = 0; i < 260; i++) {
    const gx = rr(0, W), gy = rr(y0 + 4, H), gl = rr(5, 15) * (0.4 + (gy - y0) / (H - y0));
    ctx.strokeStyle = pick(["rgba(20,120,50,0.55)", "rgba(140,255,120,0.5)", "rgba(255,255,170,0.35)"]);
    ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(gx, gy); ctx.quadraticCurveTo(gx + rr(-4, 4), gy - gl * 0.6, gx + rr(-7, 7), gy - gl); ctx.stroke();
  }
  const petal = ["#ff5d8f", "#ffd60a", "#ffffff", "#c77dff", "#ff9500"];
  for (let i = 0; i < 46; i++) {
    const fx = rr(8, W - 8), fy = rr(y0 + 16, H - 8), fr = rr(3, 6.5) * (0.5 + (fy - y0) / (H - y0));
    ctx.fillStyle = pick(petal);
    for (let p = 0; p < 5; p++) { const a = p / 5 * TAU; circ(fx + Math.cos(a) * fr, fy + Math.sin(a) * fr, fr * 0.72); ctx.fill(); }
    ctx.fillStyle = "#fff3b0"; circ(fx, fy, fr * 0.55); ctx.fill();
  }
}

/* ---------- track ribbon with kerbs, texture, skid marks ---------- */
function ribbonEdges(pts) { // pts: [x,y,halfWidth][]
  const L = [], R = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[Math.min(i + 1, pts.length - 1)], o = pts[Math.max(i - 1, 0)];
    let dx = q[0] - o[0], dy = q[1] - o[1];
    const len = Math.hypot(dx, dy) || 1; dx /= len; dy /= len;
    L.push([p[0] - dy * p[2], p[1] + dx * p[2]]);
    R.push([p[0] + dy * p[2], p[1] - dx * p[2]]);
  }
  return { L, R };
}
function drawTrack(pts, seed, opts) {
  opts = opts || {};
  const { L, R } = ribbonEdges(pts);
  // soft drop shadow on grass
  ctx.save(); ctx.translate(0, 12); ctx.globalAlpha = 0.22;
  poly(L.concat(R.slice().reverse())); ctx.fillStyle = "#063d1e"; ctx.fill(); ctx.restore();
  // kerbs: alternating red/white quads outside the asphalt edge
  const kerb = (edge, dir) => {
    for (let i = 0; i < pts.length - 1; i++) {
      const kw = Math.max(5, pts[i][2] * 0.14), kw2 = Math.max(5, pts[i + 1][2] * 0.14);
      const a = edge[i], b = edge[i + 1];
      const na = [a[0] + (a[0] - pts[i][0]) / (pts[i][2] || 1) * kw * dir,
                  a[1] + (a[1] - pts[i][1]) / (pts[i][2] || 1) * kw * dir];
      const nb = [b[0] + (b[0] - pts[i + 1][0]) / (pts[i + 1][2] || 1) * kw2 * dir,
                  b[1] + (b[1] - pts[i + 1][1]) / (pts[i + 1][2] || 1) * kw2 * dir];
      poly([a, b, nb, na]);
      ctx.fillStyle = i % 2 ? "#f8f9fa" : "#e63946"; ctx.fill();
    }
  };
  kerb(L, 1); kerb(R, 1);
  // asphalt body with vertical sheen
  poly(L.concat(R.slice().reverse()));
  const yTop = Math.min(...pts.map(p => p[1])), yBot = Math.max(...pts.map(p => p[1]));
  ctx.fillStyle = vgrad(0, yTop, yBot, [[0, "#8b97ad"], [0.45, "#626e86"], [1, "#47536c"]]);
  ctx.fill(); ink(4);
  ctx.save(); poly(L.concat(R.slice().reverse())); ctx.clip();
  // speckled aggregate
  srand(seed);
  for (let i = 0; i < 900; i++) {
    const t = rnd(), seg = Math.min(pts.length - 2, Math.floor(t * (pts.length - 1)));
    const ft = t * (pts.length - 1) - seg;
    const cx = lerp(pts[seg][0], pts[seg + 1][0], ft), cy = lerp(pts[seg][1], pts[seg + 1][1], ft);
    const hw = lerp(pts[seg][2], pts[seg + 1][2], ft), off = rr(-0.94, 0.94);
    const q = pts[seg + 1], o = pts[seg];
    let dx = q[0] - o[0], dy = q[1] - o[1]; const ln = Math.hypot(dx, dy) || 1; dx /= ln; dy /= ln;
    ctx.fillStyle = pick(["rgba(255,255,255,0.16)", "rgba(0,0,0,0.25)", "rgba(160,190,230,0.18)"]);
    circ(cx - dy * hw * off, cy + dx * hw * off, rr(1, 3.2) * (0.4 + hw / 300)); ctx.fill();
  }
  // tyre-polished dark racing line + skid arcs
  ctx.strokeStyle = "rgba(10,14,24,0.30)"; ctx.lineCap = "round";
  for (const offF of [-0.34, 0.3]) {
    ctx.beginPath();
    pts.forEach((p, i) => {
      const q = pts[Math.min(i + 1, pts.length - 1)], o = pts[Math.max(i - 1, 0)];
      let dx = q[0] - o[0], dy = q[1] - o[1]; const ln = Math.hypot(dx, dy) || 1; dx /= ln; dy /= ln;
      const px = p[0] - dy * p[2] * offF, py = p[1] + dx * p[2] * offF;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      ctx.lineWidth = Math.max(3, p[2] * 0.16);
    });
    ctx.stroke();
  }
  if (opts.skids) {
    ctx.strokeStyle = "rgba(8,10,16,0.55)";
    for (const [sx, sy, sr, a0, a1, lw] of opts.skids) {
      ctx.lineWidth = lw; ctx.beginPath(); ctx.arc(sx, sy, sr, a0, a1); ctx.stroke();
    }
  }
  ctx.restore();
  // edge lines + centre dashes
  for (const edge of [L, R]) {
    ctx.beginPath(); edge.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]));
    ctx.strokeStyle = "rgba(255,255,255,0.92)"; ctx.lineWidth = 5; ctx.stroke();
  }
  for (let i = 0; i < pts.length - 1; i += 2) {
    const a = pts[i], b = pts[i + 1];
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]);
    ctx.strokeStyle = "#ffd60a"; ctx.lineWidth = Math.max(3, a[2] * 0.07); ctx.lineCap = "round"; ctx.stroke();
  }
}
function checkeredStrip(x, y, w, h, skew) {
  const cols = 12, rows = 3, cw = w / cols, ch = h / rows;
  for (let rI = 0; rI < rows; rI++) for (let cI = 0; cI < cols; cI++) {
    ctx.fillStyle = (rI + cI) % 2 ? INK : "#ffffff";
    const ox = x + cI * cw + (rI - 1) * (skew || 0);
    ctx.fillRect(ox, y + rI * ch, cw + 1, ch + 1);
  }
  ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.strokeRect(x - (skew || 0), y, w + Math.abs(skew || 0) * 2, h);
}
function gantry(x, y, w, label, sub) {
  const postW = 26, topY = y - 128;
  for (const px of [x, x + w - postW]) {
    rrPath(px, topY, postW, 128 + 190, 8);
    ctx.fillStyle = vgrad(px, 0, px + postW, [[0, "#e63946"], [0.5, "#ff6b7a"], [1, "#a41623"]]);
    // horizontal gradient needs its own: repaint with x-gradient
    const g = ctx.createLinearGradient(px, 0, px + postW, 0);
    g.addColorStop(0, "#a41623"); g.addColorStop(0.45, "#ff6b7a"); g.addColorStop(1, "#d81b45");
    ctx.fillStyle = g; ctx.fill(); ink(4);
    for (let i = 0; i < 5; i++) { ctx.fillStyle = i % 2 ? "#fff" : INK; ctx.fillRect(px + 3, topY + 66 + i * 22, postW - 6, 11); }
    circ(px + postW / 2, topY - 8, 13); ctx.fillStyle = "#ffd60a"; ctx.fill(); ink(3.5);
  }
  rrPath(x - 18, topY - 6, w + 36, 74, 18);
  ctx.fillStyle = vgrad(0, topY - 6, topY + 68, [[0, "#2b66c4"], [1, "#143878"]]); ctx.fill(); ink(5);
  const cols = ["#ff3b30", "#ff9500", "#ffd60a", "#34c759", "#0a84ff", "#bf5af2"];
  cols.forEach((c, i) => { ctx.fillStyle = c; ctx.fillRect(x - 6 + i * (w + 12) / 6, topY + 54, (w + 12) / 6, 9); });
  text(label, x + w / 2, topY + (sub ? 22 : 30), label.length > 18 ? 37 : 44, "#ffffff", "center", 900, 7);
  if (sub) text(sub, x + w / 2, topY + 47, 19, "#ffd60a", "center", 900, 4);
  // pennant flags under banner
  for (let i = 0; i < 11; i++) {
    const fx = x + 24 + i * (w - 48) / 10;
    poly([[fx - 13, topY + 70], [fx + 13, topY + 70], [fx, topY + 96]]);
    ctx.fillStyle = cols[i % 6]; ctx.fill(); ink(2.6);
  }
}
function itemBox(x, y, s, glow) {
  ctx.save(); ctx.translate(x, y);
  if (glow) {
    const g = rgrad(0, 0, 4, s * 1.5, [[0, "rgba(120,230,255,0.75)"], [1, "rgba(120,230,255,0)"]]);
    ctx.fillStyle = g; circ(0, 0, s * 1.5); ctx.fill();
  }
  ctx.rotate(-0.06);
  // cube: top, left, right faces
  const h = s / 2;
  poly([[-h, -h * 0.55], [0, -h], [h, -h * 0.55], [0, -h * 0.12]]);
  ctx.fillStyle = "#aef3ff"; ctx.fill(); ink(4);
  poly([[-h, -h * 0.55], [0, -h * 0.12], [0, h], [-h, h * 0.55]]);
  ctx.fillStyle = vgrad(0, -h, h, [[0, "#19b5fe"], [1, "#0077b6"]]); ctx.fill(); ink(4);
  poly([[h, -h * 0.55], [0, -h * 0.12], [0, h], [h, h * 0.55]]);
  ctx.fillStyle = vgrad(0, -h, h, [[0, "#7c4dff"], [1, "#4527a0"]]); ctx.fill(); ink(4);
  text("?", -h * 0.48, h * 0.18, s * 0.62, "#ffffff", "center", 900, 6);
  text("?", h * 0.48, h * 0.18, s * 0.62, "#ffd60a", "center", 900, 6);
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  poly([[-h * 0.8, -h * 0.62], [-h * 0.2, -h * 0.88], [-h * 0.34, -h * 0.6], [-h * 0.66, -h * 0.42]]); ctx.fill();
  // sparkles
  ctx.fillStyle = "#fff7ae";
  for (const [sx, sy, sr] of [[-h - 12, -h * 0.7, 7], [h + 10, -h * 0.2, 6], [h * 0.7, -h - 12, 5]]) {
    poly([[sx, sy - sr * 1.7], [sx + sr * 0.45, sy - sr * 0.45], [sx + sr * 1.7, sy], [sx + sr * 0.45, sy + sr * 0.45],
          [sx, sy + sr * 1.7], [sx - sr * 0.45, sy + sr * 0.45], [sx - sr * 1.7, sy], [sx - sr * 0.45, sy - sr * 0.45]]);
    ctx.fill();
  }
  ctx.restore();
}
function banana(x, y, s) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.rotate(-0.25);
  ell(0, 16, 30, 8); ctx.fillStyle = "rgba(0,40,20,0.3)"; ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-26, -14); ctx.quadraticCurveTo(-6, 20, 30, 6);
  ctx.quadraticCurveTo(2, 26, -24, 2); ctx.closePath();
  ctx.fillStyle = vgrad(0, -16, 24, [[0, "#ffe45e"], [1, "#f5a623"]]); ctx.fill(); ink(3.6);
  ctx.beginPath(); ctx.moveTo(-24, -12); ctx.quadraticCurveTo(-4, 14, 26, 4);
  ctx.strokeStyle = "rgba(160,100,10,0.7)"; ctx.lineWidth = 3.4; ctx.stroke();
  ctx.fillStyle = "#7c4f30"; rrPath(-31, -22, 9, 12, 3); ctx.fill(); ink(2.6);
  ctx.restore();
}
function starShape(x, y, r, rot, fill) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot || 0);
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 5, rad = i % 2 ? r * 0.48 : r;
    const px = Math.cos(a) * rad, py = Math.sin(a) * rad;
    i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
  }
  ctx.closePath(); ctx.fillStyle = fill || "#ffd60a"; ctx.fill(); ink(3.4);
  ctx.restore();
}
function confetti(seed, n, yMax) {
  srand(seed);
  const cols = ["#ff3b30", "#ff9500", "#ffd60a", "#34c759", "#0a84ff", "#bf5af2", "#ff5d8f"];
  for (let i = 0; i < n; i++) {
    ctx.save(); ctx.translate(rr(0, W), rr(0, yMax || H)); ctx.rotate(rr(0, TAU));
    ctx.fillStyle = pick(cols);
    if (rnd() < 0.3) { circ(0, 0, rr(3, 6)); ctx.fill(); }
    else ctx.fillRect(-rr(4, 9), -3, rr(8, 17), 6);
    ctx.restore();
  }
}
function speedStreaks(seed, n, x0, x1, y0, y1) {
  srand(seed);
  ctx.lineCap = "round";
  for (let i = 0; i < n; i++) {
    const sx = rr(x0, x1), sy = rr(y0, y1), len = rr(50, 170);
    ctx.strokeStyle = "rgba(255,255,255," + rr(0.25, 0.75).toFixed(2) + ")";
    ctx.lineWidth = rr(2.5, 6);
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + len, sy + rr(-7, 7)); ctx.stroke();
  }
}
function dustPuffs(x, y, s, seed) {
  srand(seed);
  for (let i = 0; i < 9; i++) {
    const px = x + rr(-70, 10) * s, py = y + rr(-16, 8) * s, pr = rr(10, 30) * s;
    ctx.fillStyle = "rgba(240,230,210," + rr(0.35, 0.8).toFixed(2) + ")";
    circ(px, py, pr); ctx.fill();
  }
}
function fallingLeaves(seed, n) {
  srand(seed);
  const cols = ["#ffb703", "#fb8500", "#80ed99", "#ff5d8f"];
  for (let i = 0; i < n; i++) {
    ctx.save(); ctx.translate(rr(0, W), rr(60, 560)); ctx.rotate(rr(0, TAU));
    ctx.fillStyle = pick(cols); ell(0, 0, rr(7, 13), rr(3.5, 6)); ctx.fill();
    ctx.restore();
  }
}

/* ---------- huge expressive animal heads ---------- */
function earTriangle(x, y, w, h, rot, outer, inner) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
  poly([[-w / 2, 0], [0, -h], [w / 2, 0]]);
  ctx.fillStyle = outer; ctx.fill(); ink(4);
  poly([[-w * 0.26, -h * 0.12], [0, -h * 0.72], [w * 0.26, -h * 0.12]]);
  ctx.fillStyle = inner; ctx.fill();
  ctx.restore();
}
function eyeBall(x, y, rx, ry, lookX, iris) {
  ell(x, y, rx, ry); ctx.fillStyle = "#ffffff"; ctx.fill(); ink(3.6);
  circ(x + lookX * rx * 0.4, y + ry * 0.08, rx * 0.58);
  ctx.fillStyle = rgrad(x + lookX * rx * 0.4 - 3, y - 3, 2, rx * 0.62, [[0, shade(iris, 1.45)], [1, iris]]);
  ctx.fill();
  circ(x + lookX * rx * 0.4, y + ry * 0.08, rx * 0.3); ctx.fillStyle = "#101828"; ctx.fill();
  circ(x + lookX * rx * 0.4 - rx * 0.2, y - ry * 0.28, rx * 0.17); ctx.fillStyle = "#fff"; ctx.fill();
  circ(x + lookX * rx * 0.4 + rx * 0.22, y + ry * 0.3, rx * 0.09); ctx.fillStyle = "rgba(255,255,255,0.9)"; ctx.fill();
}
function drawHead(r, x, y, rad, mood, lookX) {
  mood = mood || "grin"; lookX = lookX === undefined ? 0.5 : lookX;
  ctx.save(); ctx.translate(x, y);
  const R = rad;
  // ears / tufts behind the skull
  if (r.species === "fox" || r.species === "cat") {
    earTriangle(-R * 0.62, -R * 0.62, R * 0.72, R * 1.05, -0.32, r.fur, "#ffb3c7");
    earTriangle(R * 0.62, -R * 0.62, R * 0.72, R * 1.05, 0.32, r.fur, "#ffb3c7");
    if (r.species === "fox") { // dark ear tips
      ctx.fillStyle = "#3b2a20";
      poly([[-R * 0.95, -R * 1.32], [-R * 0.78, -R * 1.62], [-R * 0.55, -R * 1.18]]); ctx.fill();
      poly([[R * 0.95, -R * 1.32], [R * 0.78, -R * 1.62], [R * 0.55, -R * 1.18]]); ctx.fill();
    }
  } else if (r.species === "rabbit") {
    for (const sgn of [-1, 1]) {
      ctx.save(); ctx.translate(sgn * R * 0.42, -R * 0.8); ctx.rotate(sgn * 0.24);
      ell(0, -R * 0.62, R * 0.3, R * 0.95); ctx.fillStyle = r.fur; ctx.fill(); ink(4);
      ell(0, -R * 0.6, R * 0.16, R * 0.72); ctx.fillStyle = "#ffb3c7"; ctx.fill();
      ctx.restore();
    }
  } else if (r.species === "bear" || r.species === "panda") {
    for (const sgn of [-1, 1]) {
      circ(sgn * R * 0.72, -R * 0.72, R * 0.42);
      ctx.fillStyle = r.species === "panda" ? "#22252d" : r.fur; ctx.fill(); ink(4);
      circ(sgn * R * 0.72, -R * 0.72, R * 0.22);
      ctx.fillStyle = r.species === "panda" ? "#3a3f4d" : "#e8b98d"; ctx.fill();
    }
  } else if (r.species === "owl") {
    earTriangle(-R * 0.66, -R * 0.7, R * 0.55, R * 0.8, -0.5, r.furD, r.fur);
    earTriangle(R * 0.66, -R * 0.7, R * 0.55, R * 0.8, 0.5, r.furD, r.fur);
  } else if (r.species === "frog") {
    for (const sgn of [-1, 1]) {
      circ(sgn * R * 0.52, -R * 0.88, R * 0.4);
      ctx.fillStyle = rgrad(sgn * R * 0.4, -R * 1.05, 3, R * 0.5, [[0, shade(r.fur, 1.35)], [1, r.furD]]);
      ctx.fill(); ink(4);
    }
  }
  // skull with painterly shading
  ell(0, 0, R, R * 0.94);
  ctx.fillStyle = rgrad(-R * 0.4, -R * 0.5, R * 0.15, R * 1.5,
    [[0, shade(r.fur, 1.5)], [0.45, r.fur], [1, r.furD]]);
  ctx.fill(); ink(5);
  // glossy crown highlight
  ctx.fillStyle = "rgba(255,255,255,0.38)";
  ell(-R * 0.38, -R * 0.58, R * 0.42, R * 0.2, -0.5); ctx.fill();
  // species face patches
  if (r.species === "penguin") {
    ell(0, R * 0.08, R * 0.8, R * 0.82); ctx.fillStyle = "#ffffff"; ctx.fill();
    ell(-R * 0.42, -R * 0.62, R * 0.34, R * 0.26, -0.5); ctx.fillStyle = r.fur; ctx.fill();
    ell(R * 0.42, -R * 0.62, R * 0.34, R * 0.26, 0.5); ctx.fillStyle = r.fur; ctx.fill();
  } else if (r.species === "owl") {
    ell(-R * 0.4, -R * 0.14, R * 0.46, R * 0.52); ctx.fillStyle = r.cream; ctx.fill();
    ell(R * 0.4, -R * 0.14, R * 0.46, R * 0.52); ctx.fillStyle = r.cream; ctx.fill();
  } else if (r.species === "panda") {
    ell(-R * 0.42, -R * 0.16, R * 0.34, R * 0.44, -0.35); ctx.fillStyle = "#22252d"; ctx.fill();
    ell(R * 0.42, -R * 0.16, R * 0.34, R * 0.44, 0.35); ctx.fillStyle = "#22252d"; ctx.fill();
  } else if (r.species === "fox" || r.species === "cat" || r.species === "rabbit") {
    // cream cheeks sweeping up
    ctx.fillStyle = r.cream;
    ctx.beginPath(); ctx.moveTo(-R * 0.98, R * 0.1);
    ctx.quadraticCurveTo(-R * 0.55, R * 0.28, -R * 0.34, R * 0.02);
    ctx.quadraticCurveTo(-R * 0.3, R * 0.95, 0, R * 0.94);
    ctx.quadraticCurveTo(R * 0.3, R * 0.95, R * 0.34, R * 0.02);
    ctx.quadraticCurveTo(R * 0.55, R * 0.28, R * 0.98, R * 0.1);
    ctx.quadraticCurveTo(R * 0.9, R * 0.9, 0, R * 0.96);
    ctx.quadraticCurveTo(-R * 0.9, R * 0.9, -R * 0.98, R * 0.1);
    ctx.closePath(); ctx.fill();
  }
  if (r.species === "cat") { // forehead stripes
    ctx.strokeStyle = r.furD; ctx.lineWidth = R * 0.09; ctx.lineCap = "round";
    for (const off of [-0.34, 0, 0.34]) {
      ctx.beginPath(); ctx.moveTo(off * R, -R * 0.88); ctx.lineTo(off * R * 0.9, -R * 0.6); ctx.stroke();
    }
  }
  if (r.species === "fox") { // forehead tuft
    poly([[-R * 0.3, -R * 0.86], [-R * 0.05, -R * 1.18], [R * 0.08, -R * 0.88], [R * 0.34, -R * 1.12], [R * 0.4, -R * 0.8]]);
    ctx.fillStyle = r.furD; ctx.fill(); ink(3.4);
  }
  // eyes
  const eyeY = r.species === "frog" ? -R * 0.88 : -R * 0.16;
  const eyeDX = r.species === "frog" ? R * 0.52 : R * 0.4;
  const iris = { fox: "#0e7fd9", panda: "#3b2a20", frog: "#7c2d12", cat: "#12b76a",
                 bear: "#5b3a1e", penguin: "#0e7fd9", owl: "#b45309", rabbit: "#7c3aed" }[r.species];
  if (mood === "happy") { // joyful closed arcs
    ctx.strokeStyle = INK; ctx.lineWidth = R * 0.1; ctx.lineCap = "round";
    for (const sgn of [-1, 1]) {
      ctx.beginPath(); ctx.arc(sgn * eyeDX, eyeY + R * 0.06, R * 0.24, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
    }
  } else {
    const big = r.species === "owl" ? 0.34 : 0.27;
    eyeBall(-eyeDX, eyeY, R * big, R * big * 1.18, lookX, iris);
    eyeBall(eyeDX, eyeY, R * big, R * big * 1.18, lookX, iris);
    // determined brows
    if (mood === "determined" || mood === "grin") {
      ctx.strokeStyle = INK; ctx.lineWidth = R * 0.11; ctx.lineCap = "round";
      const tilt = mood === "determined" ? R * 0.16 : R * 0.05;
      ctx.beginPath(); ctx.moveTo(-eyeDX - R * 0.26, eyeY - R * 0.42 + tilt * 0.2);
      ctx.lineTo(-eyeDX + R * 0.24, eyeY - R * 0.42 + tilt); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(eyeDX + R * 0.26, eyeY - R * 0.42 + tilt * 0.2);
      ctx.lineTo(eyeDX - R * 0.24, eyeY - R * 0.42 + tilt); ctx.stroke();
    }
  }
  // muzzle / beak / nose + mouth
  if (r.species === "penguin" || r.species === "owl") {
    poly([[-R * 0.3, R * 0.3], [R * 0.3, R * 0.3], [0, R * 0.68]]);
    ctx.fillStyle = vgrad(0, R * 0.28, R * 0.7, [[0, "#ffb703"], [1, "#fb8500"]]); ctx.fill(); ink(3.6);
    ctx.strokeStyle = "rgba(140,70,0,0.8)"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-R * 0.28, R * 0.34); ctx.quadraticCurveTo(0, R * 0.46, R * 0.28, R * 0.34); ctx.stroke();
  } else if (r.species === "frog") {
    ctx.strokeStyle = INK; ctx.lineWidth = R * 0.09; ctx.lineCap = "round";
    ctx.beginPath(); ctx.arc(0, R * 0.18, R * 0.62, Math.PI * 0.14, Math.PI * 0.86); ctx.stroke();
    ctx.fillStyle = "#ff8fab"; ell(0, R * 0.62, R * 0.3, R * 0.13); ctx.fill(); // tongue
    circ(-R * 0.18, R * 0.05, R * 0.045); ctx.fillStyle = INK; ctx.fill();
    circ(R * 0.18, R * 0.05, R * 0.045); ctx.fill();
  } else {
    ell(0, R * 0.52, R * 0.52, R * 0.4); ctx.fillStyle = r.cream; ctx.fill();
    // nose
    ell(0, R * 0.34, R * 0.17, R * 0.12);
    ctx.fillStyle = r.species === "rabbit" || r.species === "cat" ? "#ff5d8f" : "#2b2118"; ctx.fill(); ink(3);
    ctx.fillStyle = "rgba(255,255,255,0.75)"; ell(-R * 0.06, R * 0.3, R * 0.06, R * 0.04, -0.4); ctx.fill();
    // mouth: open grin with teeth + tongue
    if (mood === "wow") {
      ell(0, R * 0.68, R * 0.2, R * 0.24); ctx.fillStyle = "#7f1d2d"; ctx.fill(); ink(3.4);
      ell(0, R * 0.8, R * 0.13, R * 0.1); ctx.fillStyle = "#ff8fab"; ctx.fill();
    } else {
      ctx.beginPath(); ctx.arc(0, R * 0.44, R * 0.4, Math.PI * 0.12, Math.PI * 0.88); ctx.closePath();
      ctx.fillStyle = "#7f1d2d"; ctx.fill(); ink(3.6);
      ctx.save(); ctx.beginPath(); ctx.arc(0, R * 0.44, R * 0.4, Math.PI * 0.12, Math.PI * 0.88); ctx.closePath(); ctx.clip();
      ctx.fillStyle = "#ffffff"; ctx.fillRect(-R * 0.4, R * 0.44, R * 0.8, R * 0.17);
      ctx.strokeStyle = "rgba(20,33,61,0.35)"; ctx.lineWidth = 2.4;
      for (const tx of [-0.2, 0, 0.2]) { ctx.beginPath(); ctx.moveTo(tx * R, R * 0.44); ctx.lineTo(tx * R, R * 0.61); ctx.stroke(); }
      ell(0, R * 0.84, R * 0.24, R * 0.13); ctx.fillStyle = "#ff8fab"; ctx.fill();
      ctx.restore();
      if (r.species === "rabbit") { // buck teeth
        rrPath(-R * 0.11, R * 0.58, R * 0.22, R * 0.2, 4); ctx.fillStyle = "#fff"; ctx.fill(); ink(2.8);
      }
    }
    if (r.species === "cat") { // whiskers
      ctx.strokeStyle = "rgba(20,33,61,0.55)"; ctx.lineWidth = 2.6; ctx.lineCap = "round";
      for (const sgn of [-1, 1]) for (let i = 0; i < 3; i++) {
        ctx.beginPath(); ctx.moveTo(sgn * R * 0.42, R * (0.4 + i * 0.12));
        ctx.lineTo(sgn * R * 1.02, R * (0.3 + i * 0.17)); ctx.stroke();
      }
    }
  }
  // rosy cheeks
  ctx.fillStyle = "rgba(255,110,150,0.5)";
  ell(-R * 0.68, R * 0.34, R * 0.2, R * 0.12); ctx.fill();
  ell(R * 0.68, R * 0.34, R * 0.2, R * 0.12); ctx.fill();
  ctx.restore();
}

/* ---------- detailed kart + driver (side 3/4, facing right) ---------- */
function wheel(x, y, r, spin) {
  ctx.save(); ctx.translate(x, y);
  circ(0, 0, r);
  ctx.fillStyle = rgrad(-r * 0.35, -r * 0.4, r * 0.1, r * 1.25, [[0, "#4b5568"], [0.55, "#232936"], [1, "#0d1119"]]);
  ctx.fill(); ink(4.5);
  // tread blocks
  ctx.fillStyle = "rgba(255,255,255,0.20)";
  for (let i = 0; i < 10; i++) {
    const a = spin + i / 10 * TAU;
    ctx.save(); ctx.rotate(a); ctx.fillRect(r * 0.8, -r * 0.09, r * 0.17, r * 0.18); ctx.restore();
  }
  circ(0, 0, r * 0.62);
  ctx.fillStyle = rgrad(-r * 0.2, -r * 0.25, 2, r * 0.7, [[0, "#ffffff"], [0.6, "#c7d2e0"], [1, "#7d8ca3"]]);
  ctx.fill(); ink(3.6);
  ctx.strokeStyle = "#33415e"; ctx.lineWidth = r * 0.15; ctx.lineCap = "round";
  for (let i = 0; i < 5; i++) {
    const a = spin * 1.6 + i / 5 * TAU;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * r * 0.54, Math.sin(a) * r * 0.54); ctx.stroke();
  }
  circ(0, 0, r * 0.2); ctx.fillStyle = "#ffd60a"; ctx.fill(); ink(3);
  ctx.strokeStyle = "rgba(255,255,255,0.75)"; ctx.lineWidth = r * 0.09;
  ctx.beginPath(); ctx.arc(0, 0, r * 0.86, Math.PI * 1.05, Math.PI * 1.55); ctx.stroke();
  ctx.restore();
}
function flame(x, y, len, hgt, hue) {
  const cols = hue === "blue"
    ? ["rgba(80,200,255,0.85)", "rgba(30,110,255,0.9)", "#e0f7ff"]
    : ["rgba(255,120,20,0.9)", "rgba(255,60,20,0.92)", "#ffe45e"];
  for (let i = 0; i < 3; i++) {
    const l = len * (1 - i * 0.3), hh = hgt * (1 - i * 0.32);
    ctx.beginPath();
    ctx.moveTo(x, y - hh / 2);
    ctx.quadraticCurveTo(x - l * 0.55, y - hh * 0.32, x - l, y + (i - 1) * 3);
    ctx.quadraticCurveTo(x - l * 0.55, y + hh * 0.32, x, y + hh / 2);
    ctx.closePath(); ctx.fillStyle = cols[i]; ctx.fill();
  }
}
function drawKart(r, x, y, s, opts) {
  opts = opts || {};
  const tilt = opts.tilt || 0, spin = opts.spin || 0;
  ctx.save(); ctx.translate(x, y);
  // contact shadow (unrotated, grounds the kart)
  ell(6 * s, 6 * s, 205 * s, 30 * s);
  ctx.fillStyle = "rgba(4,36,22,0.42)"; ctx.fill();
  ell(0, 3 * s, 165 * s, 21 * s);
  ctx.fillStyle = "rgba(4,36,22,0.35)"; ctx.fill();
  ctx.rotate(tilt); ctx.scale(s * (opts.flip ? -1 : 1), s);
  if (opts.boost) { flame(-178, -58, opts.boost === "blue" ? 190 : 150, 52, opts.boost); flame(-172, -34, 110, 36, opts.boost); }
  // fluffy tail streaming behind
  if (r.species === "fox" || r.species === "cat" || r.species === "rabbit") {
    ctx.beginPath();
    ctx.moveTo(-118, -128);
    ctx.quadraticCurveTo(-215, -168, -238, -104);
    ctx.quadraticCurveTo(-196, -74, -128, -92);
    ctx.closePath();
    ctx.fillStyle = vgrad(0, -170, -80, [[0, shade(r.fur, 1.3)], [1, r.furD]]); ctx.fill(); ink(4);
    ctx.beginPath();
    ctx.moveTo(-238, -104); ctx.quadraticCurveTo(-214, -140, -192, -128);
    ctx.quadraticCurveTo(-206, -104, -196, -88); ctx.quadraticCurveTo(-220, -86, -238, -104);
    ctx.closePath(); ctx.fillStyle = r.cream; ctx.fill();
  }
  // rear spoiler on struts
  ctx.strokeStyle = INK; ctx.lineWidth = 11; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(-128, -96); ctx.lineTo(-152, -168); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-96, -100); ctx.lineTo(-118, -170); ctx.stroke();
  ctx.save(); ctx.translate(-138, -182); ctx.rotate(-0.1);
  rrPath(-64, -17, 128, 34, 13);
  ctx.fillStyle = vgrad(0, -17, 17, [[0, shade(r.kart, 1.45)], [0.55, r.kart], [1, r.kartD]]);
  ctx.fill(); ink(4.5);
  ctx.fillStyle = "rgba(255,255,255,0.85)"; ctx.fillRect(-64, -4, 128, 8);
  rrPath(-72, -26, 16, 52, 6); ctx.fillStyle = r.kartD; ctx.fill(); ink(3.6);
  ctx.restore();
  // seat back
  ctx.save(); ctx.translate(-72, -128); ctx.rotate(0.16);
  rrPath(-30, -72, 58, 104, 22);
  ctx.fillStyle = vgrad(0, -72, 32, [[0, "#3d4a68"], [1, "#141d33"]]); ctx.fill(); ink(4.5);
  rrPath(-19, -60, 36, 80, 15); ctx.fillStyle = "rgba(255,255,255,0.14)"; ctx.fill();
  ctx.restore();
  // chassis body: floor, side pod, nose
  ctx.beginPath();
  ctx.moveTo(-150, -52);
  ctx.quadraticCurveTo(-158, -96, -104, -104);
  ctx.lineTo(30, -108);
  ctx.quadraticCurveTo(120, -106, 168, -78);
  ctx.quadraticCurveTo(196, -60, 182, -42);
  ctx.quadraticCurveTo(120, -26, 20, -28);
  ctx.lineTo(-110, -30);
  ctx.quadraticCurveTo(-148, -32, -150, -52);
  ctx.closePath();
  ctx.fillStyle = vgrad(0, -112, -24, [[0, shade(r.kart, 1.5)], [0.45, r.kart], [1, r.kartD]]);
  ctx.fill(); ink(5);
  // racing stripe along the flank
  ctx.save(); ctx.clip();
  ctx.fillStyle = "rgba(255,255,255,0.9)";
  ctx.beginPath(); ctx.moveTo(-160, -66); ctx.quadraticCurveTo(20, -84, 196, -58);
  ctx.lineTo(196, -44); ctx.quadraticCurveTo(20, -66, -160, -50); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "rgba(255,214,10,0.95)";
  ctx.beginPath(); ctx.moveTo(-160, -50); ctx.quadraticCurveTo(20, -66, 196, -44);
  ctx.lineTo(196, -36); ctx.quadraticCurveTo(20, -56, -160, -42); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.4)";
  ell(70, -100, 92, 15, -0.06); ctx.fill();
  ctx.restore();
  // nose cone + headlight
  ctx.beginPath();
  ctx.moveTo(96, -104); ctx.quadraticCurveTo(172, -96, 188, -64);
  ctx.quadraticCurveTo(150, -52, 104, -62); ctx.closePath();
  ctx.fillStyle = vgrad(0, -104, -52, [[0, shade(r.kart, 1.65)], [1, r.kart]]); ctx.fill(); ink(4);
  ell(166, -74, 17, 12, -0.35);
  ctx.fillStyle = rgrad(160, -78, 2, 20, [[0, "#fffbe0"], [1, "#ffd60a"]]); ctx.fill(); ink(3.4);
  // front wing
  ctx.save(); ctx.translate(150, -30); ctx.rotate(0.05);
  rrPath(-58, -9, 116, 19, 8);
  ctx.fillStyle = vgrad(0, -9, 10, [[0, shade(r.kartD, 1.5)], [1, r.kartD]]); ctx.fill(); ink(4);
  ctx.restore();
  // exhaust pipes
  for (const ey of [-58, -36]) {
    rrPath(-182, ey - 10, 42, 20, 9);
    const g = ctx.createLinearGradient(0, ey - 10, 0, ey + 10);
    g.addColorStop(0, "#e8eef7"); g.addColorStop(0.5, "#8d9bb3"); g.addColorStop(1, "#4c5a75");
    ctx.fillStyle = g; ctx.fill(); ink(3.6);
    ell(-180, ey, 6, 8); ctx.fillStyle = "#141d33"; ctx.fill();
  }
  // number roundel
  circ(-18, -72, 31); ctx.fillStyle = "#ffffff"; ctx.fill(); ink(4.5);
  circ(-18, -72, 25); ctx.strokeStyle = r.kart; ctx.lineWidth = 4; ctx.stroke();
  text(String(r.num), -18, -70, 38, INK);
  // wheels (far side hinted, near side full)
  wheel(-104, -46, 40, spin + 0.6);
  wheel(118, -38, 32, spin + 1.2);
  wheel(-96, -54, 56, spin);
  wheel(112, -44, 45, spin * 1.25);
  // wheel-arch fenders
  for (const [fx, fy, fr] of [[-96, -54, 63], [112, -44, 52]]) {
    ctx.beginPath(); ctx.arc(fx, fy, fr, Math.PI * 1.02, Math.PI * 1.98);
    ctx.strokeStyle = r.kartD; ctx.lineWidth = 13; ctx.stroke();
    ctx.beginPath(); ctx.arc(fx, fy, fr + 6, Math.PI * 1.02, Math.PI * 1.98);
    ctx.strokeStyle = INK; ctx.lineWidth = 3.4; ctx.stroke();
  }
  /* driver: legs, torso, arms, scarf, giant head */
  // boot on pedal
  ctx.save(); ctx.translate(58, -66); ctx.rotate(-0.3);
  rrPath(-8, -13, 52, 26, 11); ctx.fillStyle = "#26324d"; ctx.fill(); ink(3.6);
  ctx.fillStyle = "#ffd60a"; ctx.fillRect(28, -13, 14, 26);
  ctx.restore();
  // torso in racing suit, leaning into the turn
  ctx.save(); ctx.translate(-28, -118); ctx.rotate(opts.lean || 0.1);
  ctx.beginPath();
  ctx.moveTo(-42, 26); ctx.quadraticCurveTo(-52, -52, -18, -78);
  ctx.quadraticCurveTo(26, -92, 44, -58);
  ctx.quadraticCurveTo(54, -16, 40, 26); ctx.closePath();
  ctx.fillStyle = vgrad(0, -90, 28, [[0, shade(r.suit, 1.45)], [0.55, r.suit], [1, shade(r.suit, 0.62)]]);
  ctx.fill(); ink(4.5);
  ctx.fillStyle = "rgba(255,255,255,0.92)";
  ctx.beginPath(); ctx.moveTo(-8, -84); ctx.lineTo(10, -86); ctx.lineTo(16, 26); ctx.lineTo(-2, 26); ctx.closePath(); ctx.fill();
  circ(4, -40, 13); ctx.fillStyle = "#ffd60a"; ctx.fill(); ink(3);
  starShape(4, -40, 9, 0.3, "#ffffff");
  ctx.restore();
  // scarf streaming in the wind
  ctx.beginPath();
  ctx.moveTo(-52, -196);
  ctx.quadraticCurveTo(-128, -214, -176, -188);
  ctx.quadraticCurveTo(-128, -172, -160, -152);
  ctx.quadraticCurveTo(-104, -168, -48, -172);
  ctx.closePath();
  ctx.fillStyle = vgrad(0, -214, -150, [[0, "#ffd60a"], [1, "#fb8500"]]); ctx.fill(); ink(3.8);
  // arms to the steering wheel
  ctx.strokeStyle = shade(r.suit, 0.8); ctx.lineWidth = 25; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(2, -168); ctx.quadraticCurveTo(42, -150, 66, -128); ctx.stroke();
  ctx.strokeStyle = INK; ctx.lineWidth = 27;
  ctx.globalAlpha = 0.16;
  ctx.beginPath(); ctx.moveTo(2, -160); ctx.quadraticCurveTo(42, -142, 66, -120); ctx.stroke();
  ctx.globalAlpha = 1;
  // steering column + wheel
  ctx.strokeStyle = "#33415e"; ctx.lineWidth = 10;
  ctx.beginPath(); ctx.moveTo(96, -92); ctx.lineTo(72, -126); ctx.stroke();
  ctx.save(); ctx.translate(68, -130); ctx.rotate(-0.5 + (opts.steer || 0));
  ell(0, 0, 30, 30); ctx.strokeStyle = "#141d33"; ctx.lineWidth = 11; ctx.stroke();
  ctx.strokeStyle = "#8d9bb3"; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(-26, 8); ctx.lineTo(26, 8); ctx.moveTo(0, 8); ctx.lineTo(0, 27); ctx.stroke();
  circ(0, 4, 10); ctx.fillStyle = "#ffd60a"; ctx.fill(); ink(3);
  ctx.restore();
  // glove gripping the wheel
  circ(72, -138, 17); ctx.fillStyle = "#ffffff"; ctx.fill(); ink(3.8);
  ctx.strokeStyle = "rgba(20,33,61,0.4)"; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(62, -148); ctx.lineTo(82, -146); ctx.stroke();
  // the giant head
  drawHead(r, -16, -238, 64, opts.mood || "grin", opts.look === undefined ? 0.65 : opts.look);
  // goggles pushed up on the forehead
  ctx.save(); ctx.translate(-16, -292); ctx.rotate(-0.06);
  ctx.strokeStyle = "#7c2d12"; ctx.lineWidth = 9;
  ctx.beginPath(); ctx.moveTo(-58, 6); ctx.quadraticCurveTo(0, -16, 58, 6); ctx.stroke();
  for (const gx of [-27, 27]) {
    circ(gx, 0, 21);
    ctx.fillStyle = rgrad(gx - 6, -7, 2, 24, [[0, "#d8f7ff"], [0.6, "#4cc9f0"], [1, "#0077b6"]]);
    ctx.fill(); ink(4.4);
    ctx.fillStyle = "rgba(255,255,255,0.85)"; ell(gx - 7, -8, 8, 4.5, -0.6); ctx.fill();
  }
  ctx.fillStyle = "#7c2d12"; ctx.fillRect(-8, -5, 16, 9);
  ctx.restore();
  // star-power sparkles / shield bubble
  if (opts.star) {
    srand(opts.starSeed || 5);
    for (let i = 0; i < 12; i++) starShape(rr(-190, 190), rr(-330, -30), rr(9, 20), rr(0, 3), pick(["#ffd60a", "#fff3b0", "#ffb703"]));
  }
  if (opts.shield) {
    ell(0, -150, 232, 196);
    ctx.fillStyle = "rgba(90,220,255,0.20)"; ctx.fill();
    ctx.strokeStyle = "rgba(160,240,255,0.95)"; ctx.lineWidth = 6; ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,0.9)"; ctx.lineWidth = 7; ctx.lineCap = "round";
    ctx.beginPath(); ctx.ellipse(0, -150, 214, 180, 0, Math.PI * 1.12, Math.PI * 1.48); ctx.stroke();
    srand(31);
    ctx.fillStyle = "rgba(255,255,255,0.9)";
    for (let i = 0; i < 10; i++) { const a = rr(0, TAU); circ(Math.cos(a) * 228, -150 + Math.sin(a) * 192, rr(2.5, 5)); ctx.fill(); }
  }
  ctx.restore();
  if (opts.nameTag) {
    const tw = 26 + r.name.length * 15;
    pill(x - tw / 2, y - 392 * s, tw, 34, "rgba(11,30,69,0.92)");
    text(r.name, x, y - 392 * s + 18, 21, "#ffffff");
  }
}

/* ---------- HUD shared by every shot ---------- */
function hudTop(pos, lap, lapTotal, item) {
  // position plate
  rrPath(24, 22, 196, 86, 18);
  ctx.fillStyle = vgrad(0, 22, 108, [[0, "rgba(43,102,196,0.96)"], [1, "rgba(20,56,120,0.96)"]]);
  ctx.fill(); ink(4.5);
  text("POS", 66, 46, 21, "#bdeaff");
  text(pos + "", 78, 82, 52, "#ffd60a", "center", 900, 5);
  text("/ 8", 140, 88, 30, "#ffffff");
  // lap plate
  rrPath(238, 22, 216, 86, 18);
  ctx.fillStyle = vgrad(0, 22, 108, [[0, "rgba(43,102,196,0.96)"], [1, "rgba(20,56,120,0.96)"]]);
  ctx.fill(); ink(4.5);
  text("LAP", 286, 46, 21, "#bdeaff");
  text(lap + " / " + lapTotal, 346, 82, 46, "#ffffff", "center", 900, 5);
  for (let i = 0; i < lapTotal; i++) {
    circ(402 + i * 24 - (lapTotal - 1) * 12, 42, 8);
    ctx.fillStyle = i < lap ? "#34c759" : "rgba(255,255,255,0.35)"; ctx.fill(); ink(2.6);
  }
  // item slot
  rrPath(W - 150, 22, 126, 108, 18);
  ctx.fillStyle = vgrad(0, 22, 130, [[0, "rgba(69,39,160,0.96)"], [1, "rgba(40,18,96,0.96)"]]);
  ctx.fill(); ink(4.5);
  text("ITEM", W - 87, 42, 19, "#d8b4fe");
  if (item === "turbo") { flame(W - 52, 92, 62, 40, "orange"); text("TURBO", W - 87, 122, 16, "#ffd60a"); }
  else if (item === "star") { starShape(W - 87, 84, 30, 0.2); text("STAR", W - 87, 122, 16, "#ffd60a"); }
  else if (item === "shield") {
    circ(W - 87, 84, 27); ctx.fillStyle = "rgba(90,220,255,0.35)"; ctx.fill();
    ctx.strokeStyle = "#a0f0ff"; ctx.lineWidth = 5; ctx.stroke();
    text("SHIELD", W - 87, 122, 16, "#a0f0ff");
  } else if (item === "banana") { banana(W - 87, 82, 0.95); text("BANANA", W - 87, 122, 16, "#ffe45e"); }
  else text("—", W - 87, 88, 40, "rgba(255,255,255,0.5)");
}
function standings(order, highlightId, x, y) {
  rrPath(x, y, 196, 8 * 33 + 46, 16);
  ctx.fillStyle = "rgba(20,56,120,0.9)"; ctx.fill(); ink(4);
  text("STANDINGS", x + 98, y + 24, 19, "#bdeaff");
  order.forEach((id, i) => {
    const r = byId(id), ry = y + 52 + i * 33;
    if (id === highlightId) { rrPath(x + 8, ry - 15, 180, 30, 9); ctx.fillStyle = "#ffd60a"; ctx.fill(); }
    circ(x + 30, ry, 12); ctx.fillStyle = r.kart; ctx.fill(); ink(2.8);
    text(String(i + 1), x + 52, ry + 1, 20, id === highlightId ? INK : "#ffd60a");
    text(r.name, x + 66, ry + 1, 19, id === highlightId ? INK : "#ffffff", "left");
  });
}
function speedometer(x, y, kmh) {
  circ(x, y, 74);
  ctx.fillStyle = vgrad(0, y - 74, y + 74, [[0, "rgba(43,102,196,0.96)"], [1, "rgba(20,56,120,0.96)"]]);
  ctx.fill(); ink(5);
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.78 + i / 10 * Math.PI * 1.44;
    const hot = i >= 8;
    ctx.strokeStyle = hot ? "#ff5d73" : "#8fd8ff"; ctx.lineWidth = hot ? 6 : 4; ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * 52, y + Math.sin(a) * 52);
    ctx.lineTo(x + Math.cos(a) * 64, y + Math.sin(a) * 64);
    ctx.stroke();
  }
  const na = Math.PI * 0.78 + clamp(kmh / 200, 0, 1) * Math.PI * 1.44;
  ctx.strokeStyle = "#ffd60a"; ctx.lineWidth = 8; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(x - Math.cos(na) * 14, y - Math.sin(na) * 14);
  ctx.lineTo(x + Math.cos(na) * 56, y + Math.sin(na) * 56); ctx.stroke();
  circ(x, y, 11); ctx.fillStyle = "#ffffff"; ctx.fill(); ink(3.4);
  text(String(kmh), x, y + 38, 34, "#ffffff", "center", 900, 4);
  text("km/h", x, y + 60, 16, "#8fd8ff");
}
const MINI_TRACK = [[0.18, 0.78], [0.1, 0.45], [0.24, 0.18], [0.52, 0.1], [0.8, 0.2], [0.92, 0.48], [0.78, 0.8], [0.46, 0.9]];
function minimap(x, y, w, h, dots) {
  rrPath(x, y, w, h, 16);
  ctx.fillStyle = "rgba(8,60,34,0.9)"; ctx.fill(); ink(4);
  const px = p => x + 14 + p[0] * (w - 28), py = p => y + 12 + p[1] * (h - 24);
  ctx.beginPath();
  MINI_TRACK.forEach((p, i) => i ? ctx.lineTo(px(p), py(p)) : ctx.moveTo(px(p), py(p)));
  ctx.closePath();
  ctx.strokeStyle = "#f8f9fa"; ctx.lineWidth = 15; ctx.lineJoin = "round"; ctx.stroke();
  ctx.strokeStyle = "#3d4457"; ctx.lineWidth = 10; ctx.stroke();
  ctx.strokeStyle = "#ffd60a"; ctx.lineWidth = 2.4; ctx.setLineDash([6, 6]); ctx.stroke(); ctx.setLineDash([]);
  for (const d of dots) {
    circ(px(d.p), py(d.p), d.big ? 9 : 6.5);
    ctx.fillStyle = d.color; ctx.fill(); ink(2.6);
  }
  text("MAP", x + w / 2, y + 17, 15, "rgba(255,255,255,0.85)");
}
function bannerRibbon(cx, y, str, size, bg, fg) {
  const w = str.length * size * 0.62 + 90;
  poly([[cx - w / 2 - 44, y + 8], [cx - w / 2 + 6, y + 8], [cx - w / 2 + 6, y + 62], [cx - w / 2 - 44, y + 62], [cx - w / 2 - 22, y + 35]]);
  ctx.fillStyle = shade(bg, 0.7); ctx.fill(); ink(4);
  poly([[cx + w / 2 + 44, y + 8], [cx + w / 2 - 6, y + 8], [cx + w / 2 - 6, y + 62], [cx + w / 2 + 44, y + 62], [cx + w / 2 + 22, y + 35]]);
  ctx.fillStyle = shade(bg, 0.7); ctx.fill(); ink(4);
  rrPath(cx - w / 2, y, w, 70, 16);
  ctx.fillStyle = vgrad(0, y, y + 70, [[0, shade(bg, 1.35)], [1, bg]]); ctx.fill(); ink(5);
  text(str, cx, y + 37, size, fg, "center", 900, 6);
}
function trophy(x, y, s) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  const gold = vgrad(0, -120, 90, [[0, "#fff3b0"], [0.4, "#ffd60a"], [0.75, "#f5a623"], [1, "#b45309"]]);
  // handles
  ctx.strokeStyle = "#d97706"; ctx.lineWidth = 15;
  ctx.beginPath(); ctx.arc(-58, -62, 34, Math.PI * 0.55, Math.PI * 1.55); ctx.stroke();
  ctx.beginPath(); ctx.arc(58, -62, 34, Math.PI * -0.55, Math.PI * 0.45); ctx.stroke();
  ctx.strokeStyle = INK; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(-58, -62, 42, Math.PI * 0.55, Math.PI * 1.55); ctx.stroke();
  ctx.beginPath(); ctx.arc(58, -62, 42, Math.PI * -0.55, Math.PI * 0.45); ctx.stroke();
  // cup
  ctx.beginPath();
  ctx.moveTo(-62, -118); ctx.lineTo(62, -118);
  ctx.quadraticCurveTo(60, -30, 24, -4);
  ctx.lineTo(-24, -4); ctx.quadraticCurveTo(-60, -30, -62, -118);
  ctx.closePath(); ctx.fillStyle = gold; ctx.fill(); ink(5);
  ctx.fillStyle = "rgba(255,255,255,0.65)"; ell(-34, -78, 13, 34, 0.18); ctx.fill();
  starShape(0, -68, 27, 0.15, "#fff7ae");
  // stem + base
  rrPath(-13, -6, 26, 42, 6); ctx.fillStyle = gold; ctx.fill(); ink(4);
  rrPath(-46, 34, 92, 22, 7); ctx.fillStyle = vgrad(0, 34, 56, [[0, "#8d5a3b"], [1, "#5b3a1e"]]); ctx.fill(); ink(4);
  rrPath(-58, 54, 116, 20, 7); ctx.fillStyle = vgrad(0, 54, 74, [[0, "#a9744f"], [1, "#6b4226"]]); ctx.fill(); ink(4);
  text("1st", 0, 65, 19, "#ffd60a");
  ctx.restore();
}

/* ---------- SHOT 1: cover — the whole grid under the gantry ---------- */
function sceneCover() {
  drawSky(1136, 104, false);
  rainbowArc(640, 486, 452, 0.9);
  cloud(170, 92, 1.05); cloud(520, 64, 0.8); cloud(900, 150, 0.72, "#ffeef7");
  balloon(120, 238, 0.82, "#ff5d8f", "#ffd60a");
  balloon(1172, 300, 0.66, "#0a84ff", "#ffffff");
  birds(700, 96, 4, 1);
  mountains(472, 11, ["#7fb2e8", "#4a6fb5", "#54749f", "#31497a"]);
  grassBand(428, 21);
  pineForest(452, 31, 0.55, 0.95, -10, 300);
  pineForest(452, 37, 0.55, 0.95, 990, 1300);
  grandstand(6, 330, 296, 108, 41, "GO FOXY!");
  grandstand(978, 330, 296, 108, 43, "RAINBOW GP");
  // perspective track sweeping to the horizon
  drawTrack([[330, 780, 470], [400, 656, 368], [478, 556, 272], [556, 482, 196],
             [616, 430, 138], [652, 396, 96], [668, 372, 64]], 51);
  checkeredStrip(196, 694, 900, 36, -7);
  // painted grid slots
  ctx.strokeStyle = "rgba(255,255,255,0.85)"; ctx.lineWidth = 5;
  for (const [gx, gy, gw] of [[238, 640, 380], [700, 616, 340], [120, 528, 260], [884, 516, 250]]) {
    ctx.strokeRect(gx, gy, gw, 44);
  }
  gantry(296, 306, 688, "RAINBOW RIDGE", "KART GRAND PRIX ★ 3 LAPS ★ 8 RACERS");
  itemBox(142, 486, 78, true);
  itemBox(1150, 478, 78, true);
  itemBox(640, 352, 52, true);
  // back row to front row
  drawKart(byId("owl"), 596, 478, 0.44, { mood: "determined", spin: 0.4 });
  drawKart(byId("rabbit"), 764, 484, 0.46, { mood: "grin", spin: 1.1 });
  drawKart(byId("bear"), 452, 532, 0.58, { mood: "determined", spin: 0.2 });
  drawKart(byId("penguin"), 842, 528, 0.56, { mood: "wow", spin: 0.9 });
  drawKart(byId("frog"), 258, 598, 0.74, { mood: "happy", spin: 0.5 });
  drawKart(byId("cat"), 1036, 584, 0.7, { mood: "grin", spin: 1.6 });
  drawKart(byId("panda"), 902, 692, 0.94, { mood: "determined", spin: 0.7, lean: 0.05 });
  drawKart(byId("fox"), 408, 706, 1.06, { mood: "grin", spin: 0.3, boost: "orange", lean: 0.12 });
  fallingLeaves(61, 16);
  confetti(67, 60, 300);
  hudTop(1, 1, 3, "turbo");
  pill(452, 664, 376, 44, "rgba(11,30,69,0.94)");
  text("DRIFT ★ BOOST ★ ITEMS ★ WIN!", 640, 687, 23, "#ffd60a");
}

/* ---------- SHOT 2: play — hairpin overtake by the waterfall ---------- */
function scenePlay() {
  drawSky(150, 96, false);
  cloud(430, 78, 0.9); cloud(820, 120, 1.1); cloud(1160, 66, 0.75, "#ffeef7");
  balloon(330, 210, 0.62, "#34c759", "#ffffff");
  birds(560, 150, 5, 0.9);
  mountains(440, 71, ["#8fd0c8", "#3f8f7a", "#5a7f8c", "#2c4a63"]);
  grassBand(404, 73);
  pineForest(436, 79, 0.6, 1.05, -10, 760);
  waterfall(1136, 196, 128, 252);
  // river curling away from the falls
  ctx.beginPath();
  ctx.moveTo(1064, 470); ctx.quadraticCurveTo(1180, 540, 1130, 640);
  ctx.quadraticCurveTo(1100, 700, 1160, 730); ctx.lineTo(1280, 730); ctx.lineTo(1280, 470);
  ctx.quadraticCurveTo(1180, 440, 1064, 470); ctx.closePath();
  ctx.fillStyle = vgrad(0, 440, 730, [[0, "#7fe3ff"], [1, "#1287d9"]]); ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.75)"; ctx.lineWidth = 4;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath(); ctx.moveTo(1120 + i * 26, 520 + i * 52);
    ctx.quadraticCurveTo(1170 + i * 20, 536 + i * 52, 1224, 522 + i * 52); ctx.stroke();
  }
  leafTree(96, 452, 0.95, ["#128a43", "#2fbf71", "#8dff9e"]);
  // S-curve hairpin climbing to the right
  drawTrack([[-80, 790, 320], [200, 700, 292], [460, 622, 248], [676, 530, 204],
             [824, 438, 162], [908, 356, 122], [1018, 296, 90], [1160, 258, 62]], 83,
            { skids: [[520, 560, 210, 0.5, 1.5, 13], [548, 548, 196, 0.55, 1.45, 11], [830, 400, 150, 2.4, 3.3, 9]] });
  // chevron warning board on the hairpin
  ctx.save(); ctx.translate(742, 330); ctx.rotate(-0.05);
  rrPath(-86, -34, 172, 68, 12); ctx.fillStyle = "#ffd60a"; ctx.fill(); ink(5);
  ctx.strokeStyle = INK; ctx.lineWidth = 15; ctx.lineCap = "round"; ctx.lineJoin = "round";
  for (const ox of [-48, 0, 48]) {
    ctx.beginPath(); ctx.moveTo(ox - 16, -20); ctx.lineTo(ox + 14, 0); ctx.lineTo(ox - 16, 20); ctx.stroke();
  }
  ctx.fillStyle = "#6b4226"; ctx.fillRect(-8, 34, 16, 54); ink(3);
  ctx.restore();
  itemBox(604, 512, 72, true);
  itemBox(736, 432, 60, true);
  itemBox(862, 362, 50, true);
  banana(352, 702, 1.2);
  // rivals ahead, hero lunging past, chaser behind
  drawKart(byId("frog"), 1052, 436, 0.56, { mood: "determined", spin: 2.2, tilt: -0.05 });
  drawKart(byId("cat"), 788, 492, 0.64, { mood: "wow", spin: 1.4, tilt: -0.06, look: -0.7 });
  drawKart(byId("panda"), 946, 556, 0.8, { mood: "determined", spin: 0.8, tilt: -0.04 });
  dustPuffs(330, 668, 1.15, 89);
  drawKart(byId("bear"), 262, 664, 0.72, { mood: "determined", spin: 1.9, tilt: 0.03 });
  speedStreaks(97, 26, 60, 760, 300, 620);
  drawKart(byId("fox"), 524, 682, 1.04, { mood: "determined", spin: 2.6, tilt: -0.055, lean: 0.22, steer: -0.5, boost: "blue" });
  fallingLeaves(101, 22);
  hudTop(4, 2, 3, "turbo");
  bannerRibbon(640, 122, "OVERTAKE!", 40, "#e63946", "#ffffff");
  standings(["frog", "cat", "panda", "fox", "bear", "rabbit", "penguin", "owl"], "fox", 24, 148);
  minimap(24, 556, 196, 142, [
    { p: [0.72, 0.3], color: "#ffb703" }, { p: [0.62, 0.42], color: "#9d4edd" },
    { p: [0.55, 0.55], color: "#12b76a" }, { p: [0.44, 0.68], color: "#e63946", big: true },
    { p: [0.3, 0.8], color: "#4361ee" }]);
  speedometer(1176, 612, 168);
}

/* ---------- SHOT 3: mech — drift boost + star + shield, final lap ---------- */
function cliff(x, y, w, h, flip) {
  ctx.save(); ctx.translate(x, y); ctx.scale(flip ? -1 : 1, 1);
  poly([[0, h], [0, 60], [w * 0.42, 0], [w * 0.78, 44], [w, 130], [w * 0.82, h]]);
  ctx.fillStyle = vgrad(0, 0, h, [[0, "#e8a06a"], [0.5, "#c46a3d"], [1, "#7c3f21"]]);
  ctx.fill(); ink(4);
  ctx.save(); poly([[0, h], [0, 60], [w * 0.42, 0], [w * 0.78, 44], [w, 130], [w * 0.82, h]]); ctx.clip();
  const strata = ["rgba(255,220,170,0.55)", "rgba(120,55,25,0.45)", "rgba(255,180,120,0.5)", "rgba(90,40,18,0.4)"];
  strata.forEach((c, i) => {
    ctx.fillStyle = c;
    ctx.beginPath(); ctx.moveTo(-10, 60 + i * h / 4.4);
    ctx.quadraticCurveTo(w * 0.5, 34 + i * h / 4.4, w + 10, 84 + i * h / 4.4);
    ctx.lineTo(w + 10, 108 + i * h / 4.4); ctx.quadraticCurveTo(w * 0.5, 62 + i * h / 4.4, -10, 88 + i * h / 4.4);
    ctx.closePath(); ctx.fill();
  });
  ctx.restore();
  // grassy cap + pines on top
  ell(w * 0.42, 6, w * 0.46, 20); ctx.fillStyle = "#2fbf71"; ctx.fill(); ink(3.4);
  pine(w * 0.24, 2, 0.62); pine(w * 0.58, -2, 0.8);
  ctx.restore();
}
function sceneMech() {
  drawSky(640, 92, true);
  rainbowArc(1080, 430, 330, 0.75);
  cloud(210, 84, 0.95); cloud(1010, 130, 1.05, "#fff1d6"); cloud(620, 210, 0.62);
  balloon(1168, 252, 0.7, "#ff9500", "#e63946");
  birds(880, 84, 4, 1);
  mountains(446, 103, ["#b8a6e8", "#6d5bb5", "#7a6a9e", "#40356e"]);
  grassBand(410, 107);
  cliff(-30, 300, 250, 330, false);
  cliff(1310, 286, 270, 350, true);
  pineForest(442, 109, 0.55, 0.9, 240, 1040);
  // summit curve diving toward the finish
  drawTrack([[1340, 810, 370], [1060, 706, 316], [806, 616, 262], [592, 526, 210],
             [424, 446, 166], [302, 380, 126], [206, 330, 94], [128, 294, 66]], 113,
            { skids: [[700, 560, 260, 0.9, 2.0, 15], [728, 542, 244, 0.95, 1.95, 12]] });
  gantry(52, 262, 500, "FINISH", "★ CROSS IT FIRST ★");
  ctx.save(); ctx.translate(1006, 668); ctx.rotate(-0.16);
  checkeredStrip(-270, -22, 540, 44, 0);
  ctx.restore();
  itemBox(1010, 470, 72, true);
  itemBox(902, 556, 54, true);
  banana(952, 628, 1.1);
  // chasers eating dust
  drawKart(byId("rabbit"), 196, 512, 0.56, { mood: "wow", spin: 1.2, tilt: 0.04 });
  drawKart(byId("penguin"), 398, 540, 0.62, { mood: "determined", spin: 2.4, tilt: 0.03 });
  drawKart(byId("panda"), 268, 612, 0.76, { mood: "determined", spin: 0.6, tilt: 0.05 });
  dustPuffs(470, 640, 1.3, 127);
  speedStreaks(131, 34, 240, 1080, 260, 600);
  // hero: full drift, blue boost, star power, shield bubble
  drawKart(byId("fox"), 672, 648, 1.08, {
    mood: "grin", spin: 3.4, tilt: -0.085, lean: 0.3, steer: -0.85,
    boost: "blue", star: true, starSeed: 137, shield: true });
  fallingLeaves(139, 18);
  hudTop(1, 3, 3, "star");
  bannerRibbon(758, 120, "FINAL LAP!", 42, "#7c3aed", "#ffffff");
  standings(["fox", "panda", "penguin", "rabbit", "cat", "frog", "bear", "owl"], "fox", 1060, 150);
  minimap(24, 556, 196, 142, [
    { p: [0.3, 0.82], color: "#12b76a" }, { p: [0.42, 0.72], color: "#00b4d8" },
    { p: [0.58, 0.6], color: "#e63946", big: true }, { p: [0.2, 0.68], color: "#ff5d8f" }]);
  // drift-boost gauge, charged to blue
  rrPath(430, 656, 420, 50, 25);
  ctx.fillStyle = "rgba(11,30,69,0.94)"; ctx.fill(); ink(4);
  rrPath(442, 668, 396, 26, 13);
  const dg = ctx.createLinearGradient(442, 0, 838, 0);
  dg.addColorStop(0, "#ffd60a"); dg.addColorStop(0.55, "#fb8500"); dg.addColorStop(1, "#19b5fe");
  ctx.fillStyle = dg; ctx.fill(); ink(3);
  text("DRIFT BOOST MAX!", 640, 682, 22, "#ffffff", "center", 900, 5);
  speedometer(1176, 612, 196);
}

/* ---------- SHOT 4: victory — podium, trophy, full results ---------- */
function sceneVictory() {
  drawSky(168, 92, false);
  rainbowArc(470, 492, 428, 0.92);
  cloud(560, 76, 0.9); cloud(1030, 110, 1.0, "#ffeef7");
  balloon(1120, 268, 0.72, "#bf5af2", "#ffd60a");
  balloon(84, 250, 0.6, "#0a84ff", "#34c759");
  birds(760, 90, 4, 0.95);
  mountains(468, 149, ["#7fb2e8", "#4a6fb5", "#54749f", "#31497a"]);
  grassBand(432, 151);
  grandstand(0, 322, 330, 112, 157, "CHAMPION!");
  pineForest(458, 163, 0.55, 0.9, 700, 920);
  // finish straight in the foreground
  drawTrack([[-60, 786, 158], [360, 748, 150], [820, 748, 150], [1340, 786, 158]], 167);
  checkeredStrip(120, 690, 700, 34, -6);
  // podium steps
  const step = (x, y, w, h, top, body, num) => {
    rrPath(x, y, w, h, 10);
    ctx.fillStyle = vgrad(0, y, y + h, [[0, top], [1, body]]); ctx.fill(); ink(5);
    ctx.fillStyle = "rgba(255,255,255,0.5)"; ctx.fillRect(x + 8, y + 7, w - 16, 12);
    text(num, x + w / 2, y + h / 2 + 16, 64, "rgba(255,255,255,0.95)", "center", 900, 7);
  };
  step(238, 534, 186, 96, "#e8eef7", "#8d9bb3", "2");
  step(618, 564, 186, 66, "#f0b27a", "#b46a35", "3");
  step(416, 466, 228, 164, "#ffe45e", "#f5a623", "1");
  // medallists on their steps
  drawKart(byId("panda"), 298, 534, 0.6, { mood: "happy", spin: 0.4 });
  drawKart(byId("frog"), 736, 570, 0.56, { mood: "happy", spin: 1.0 });
  drawKart(byId("fox"), 528, 466, 0.82, { mood: "happy", spin: 0.2, star: true, starSeed: 173 });
  // the big trophy, glowing beside the champion
  const tg = rgrad(816, 292, 8, 138, [[0, "rgba(255,236,150,0.9)"], [1, "rgba(255,236,150,0)"]]);
  ctx.fillStyle = tg; circ(816, 292, 138); ctx.fill();
  trophy(816, 318, 0.98);
  starShape(724, 196, 20, 0.4); starShape(884, 238, 15, 0.9); starShape(862, 402, 17, 0.2);
  // the rest of the field celebrating on the straight
  drawKart(byId("rabbit"), 128, 696, 0.5, { mood: "happy", spin: 0.7 });
  drawKart(byId("cat"), 300, 706, 0.52, { mood: "happy", spin: 1.3 });
  drawKart(byId("penguin"), 852, 700, 0.5, { mood: "happy", spin: 0.9 });
  itemBox(150, 520, 64, true);
  confetti(179, 150, 640);
  hudTop(1, 3, 3, "star");
  bannerRibbon(452, 124, "YOU WIN! ★ 1st", 46, "#f5a623", "#ffffff");
  // full results board
  rrPath(892, 162, 364, 448, 20);
  ctx.fillStyle = vgrad(0, 162, 610, [[0, "rgba(43,102,196,0.97)"], [1, "rgba(20,56,120,0.97)"]]);
  ctx.fill(); ink(5);
  text("★ RESULTS ★", 1074, 198, 32, "#ffd60a", "center", 900, 5);
  const results = [["fox", "2:41.07"], ["panda", "2:43.52"], ["frog", "2:44.18"], ["cat", "2:46.90"],
                   ["bear", "2:48.31"], ["penguin", "2:50.64"], ["owl", "2:52.20"], ["rabbit", "2:55.47"]];
  results.forEach(([id, time], i) => {
    const r = byId(id), ry = 244 + i * 45;
    if (i === 0) { rrPath(906, ry - 20, 336, 40, 11); ctx.fillStyle = "#ffd60a"; ctx.fill(); ink(3.4); }
    circ(934, ry, 14); ctx.fillStyle = r.kart; ctx.fill(); ink(3);
    text(String(i + 1), 962, ry + 1, 24, i === 0 ? INK : "#ffd60a");
    text(r.name, 984, ry + 1, 23, i === 0 ? INK : "#ffffff", "left");
    text(time, 1232, ry + 1, 22, i === 0 ? INK : "#8fd8ff", "right");
  });
  pill(430, 662, 420, 44, "rgba(11,30,69,0.94)");
  text("RAINBOW RIDGE CHAMPION!", 640, 685, 24, "#ffd60a");
}
const SCENES = { cover: sceneCover, play: scenePlay, mech: sceneMech, victory: sceneVictory };

/* ---------- playable race: closed mountain loop, 7 AI rivals ---------- */
const CTRL = [[250, 560], [170, 360], [280, 180], [560, 120], [880, 150], [1090, 280],
              [1060, 500], [820, 610], [520, 640], [330, 620]];
const TRACK = (() => {
  const pts = [], N = CTRL.length, per = 60;
  for (let i = 0; i < N; i++) {
    const p0 = CTRL[(i - 1 + N) % N], p1 = CTRL[i], p2 = CTRL[(i + 1) % N], p3 = CTRL[(i + 2) % N];
    for (let j = 0; j < per; j++) {
      const t = j / per, t2 = t * t, t3 = t2 * t;
      pts.push([
        0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
        0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)]);
    }
  }
  const cum = [0];
  for (let i = 1; i <= pts.length; i++) {
    const a = pts[i - 1], b = pts[i % pts.length];
    cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  return { pts, cum, len: cum[pts.length], half: 64 };
})();
function trackPoint(s, lat) {
  const L = TRACK.len;
  s = ((s % L) + L) % L;
  let lo = 0, hi = TRACK.pts.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (TRACK.cum[mid + 1] < s) lo = mid + 1; else hi = mid; }
  const i = lo, a = TRACK.pts[i], b = TRACK.pts[(i + 1) % TRACK.pts.length];
  const segLen = TRACK.cum[i + 1] - TRACK.cum[i] || 1, t = (s - TRACK.cum[i]) / segLen;
  const x = lerp(a[0], b[0], t), y = lerp(a[1], b[1], t);
  const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
  return { x: x - Math.sin(ang) * lat, y: y + Math.cos(ang) * lat, ang };
}
const keys = {};
let muted = false, audioCtx = null;
function beep(freq, dur, type, vol) {
  if (muted) return;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.type = type || "square"; o.frequency.value = freq;
    g.gain.setValueAtTime(vol || 0.05, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
    o.connect(g).connect(audioCtx.destination); o.start(); o.stop(audioCtx.currentTime + dur);
  } catch (e) { /* audio is optional */ }
}
const ITEMS = ["turbo", "shield", "banana", "star"];
let G = null;
function newRacer(r, slot) {
  return { r, s: -slot * 46, lat: (slot % 2 ? 30 : -30), speed: 0, lap: 1,
           item: null, boostT: 0, shieldT: 0, starT: 0, spinT: 0,
           skill: 0.9 + (7 - slot) * 0.016, wob: Math.random() * TAU, finished: 0 };
}
function resetRace() {
  G = {
    mode: "countdown", t: 0, count: 3.6, msg: "", msgT: 0, paused: false,
    player: newRacer(RACERS[0], 7),
    ai: RACERS.slice(1).map((r, i) => newRacer(r, i)),
    pickups: [], bananas: [], raceT: 0,
  };
  for (let i = 0; i < 10; i++) {
    G.pickups.push({ s: TRACK.len * (i + 0.5) / 10, lat: [-34, 0, 34][i % 3], respawn: 0 });
  }
}
function progress(k) { return (k.lap - 1) * TRACK.len + k.s; }
function raceOrder() {
  return [G.player, ...G.ai].slice().sort((a, b) => progress(b) - progress(a));
}
addEventListener("keydown", e => {
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " "].includes(e.key)) e.preventDefault();
  keys[e.key.toLowerCase()] = true;
  if (e.key.toLowerCase() === "m") { muted = !muted; }
  if (e.key === "Enter" && (!G || G.mode === "menu" || G.mode === "finish")) { resetRace(); beep(660, 0.12); }
  if (e.key.toLowerCase() === "p" && G) G.paused = !G.paused;
  if (e.key.toLowerCase() === "x" && G && G.mode === "race") useItem(G.player);
});
addEventListener("keyup", e => { keys[e.key.toLowerCase()] = false; });
canvas.addEventListener("pointerdown", () => {
  if (!G || G.mode === "menu" || G.mode === "finish") { resetRace(); beep(660, 0.12); }
});
document.querySelectorAll("[data-key]").forEach(btn => {
  const k = btn.getAttribute("data-key");
  const on = e => { e.preventDefault(); keys[k] = true; if (k === "x" && G && G.mode === "race") useItem(G.player); };
  const off = e => { e.preventDefault(); keys[k] = false; };
  btn.addEventListener("pointerdown", on);
  btn.addEventListener("pointerup", off);
  btn.addEventListener("pointerleave", off);
});
function useItem(k) {
  if (!k.item || k.spinT > 0) return;
  const it = k.item; k.item = null;
  if (it === "turbo") { k.boostT = Math.max(k.boostT, 1.6); if (k === G.player) beep(220, 0.35, "sawtooth", 0.06); }
  else if (it === "star") { k.starT = 5; k.boostT = Math.max(k.boostT, 5); if (k === G.player) [880, 1108, 1318].forEach((f, i) => setTimeout(() => beep(f, 0.14), i * 90)); }
  else if (it === "shield") { k.shieldT = 8; if (k === G.player) beep(1046, 0.18, "sine", 0.06); }
  else if (it === "banana") { G.bananas.push({ s: k.s - 40, lat: k.lat, owner: k.r.id, age: 0 }); if (k === G.player) beep(392, 0.14); }
}

function advanceKart(k, dt, targetSpeed, steer) {
  const offTrack = Math.abs(k.lat) > TRACK.half;
  let max = targetSpeed * (offTrack ? 0.52 : 1);
  if (k.boostT > 0) max += 190;
  if (k.spinT > 0) max = 40;
  k.speed += clamp(max - k.speed, -520 * dt, 300 * dt);
  k.s += k.speed * dt;
  k.lat = clamp(k.lat + steer * dt * (140 + k.speed * 0.35), -TRACK.half - 46, TRACK.half + 46);
  if (k.s >= TRACK.len) {
    k.s -= TRACK.len; k.lap++;
    if (k === G.player) {
      if (k.lap === 3) { G.msg = "FINAL LAP!"; G.msgT = 2.2; beep(988, 0.2); }
      else if (k.lap === 2) { G.msg = "LAP 2!"; G.msgT = 1.8; beep(784, 0.16); }
      if (k.lap > 3) finishRace();
    }
  }
  k.boostT = Math.max(0, k.boostT - dt);
  k.shieldT = Math.max(0, k.shieldT - dt);
  k.starT = Math.max(0, k.starT - dt);
  k.spinT = Math.max(0, k.spinT - dt);
}
function checkPickups(k) {
  for (const p of G.pickups) {
    if (p.respawn > 0 || k.item) continue;
    let ds = Math.abs(((k.s - p.s) % TRACK.len + TRACK.len * 1.5) % TRACK.len - TRACK.len / 2);
    if (ds < 34 && Math.abs(k.lat - p.lat) < 36) {
      k.item = ITEMS[Math.floor(Math.random() * ITEMS.length)];
      p.respawn = 6;
      if (k === G.player) beep(1318, 0.12, "sine", 0.06);
      else setTimeout(() => { if (G && G.mode === "race") useItem(k); }, 600 + Math.random() * 1600);
    }
  }
}
function checkBananas(k) {
  for (let i = G.bananas.length - 1; i >= 0; i--) {
    const b = G.bananas[i];
    if (b.age < 0.8 && b.owner === k.r.id) continue;
    let ds = Math.abs(((k.s - b.s) % TRACK.len + TRACK.len * 1.5) % TRACK.len - TRACK.len / 2);
    if (ds < 30 && Math.abs(k.lat - b.lat) < 32) {
      G.bananas.splice(i, 1);
      if (k.starT > 0) continue;
      if (k.shieldT > 0) { k.shieldT = 0; if (k === G.player) beep(1568, 0.15, "sine", 0.06); continue; }
      k.spinT = 1.4; k.speed *= 0.25;
      if (k === G.player) { G.msg = "BANANA SLIP!"; G.msgT = 1.6; beep(196, 0.4, "sawtooth", 0.06); }
    }
  }
}
function finishRace() {
  G.mode = "finish";
  G.finalOrder = raceOrder();
  G.playerPos = G.finalOrder.indexOf(G.player) + 1;
  [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => beep(f, 0.22), i * 140));
}
let driftCharge = 0, wasDrifting = false;
function update(dt) {
  if (!G || G.paused) return;
  G.t += dt;
  if (G.msgT > 0) G.msgT -= dt;
  if (G.mode === "countdown") {
    const prev = Math.ceil(G.count);
    G.count -= dt;
    if (Math.ceil(G.count) !== prev && G.count > 0) beep(440, 0.14);
    if (G.count <= 0) { G.mode = "race"; G.msg = "GO!"; G.msgT = 1.1; beep(880, 0.3); }
    return;
  }
  if (G.mode !== "race") return;
  G.raceT += dt;
  const p = G.player;
  const gas = keys["arrowup"] || keys["w"];
  const brake = keys["arrowdown"] || keys["s"];
  const left = keys["arrowleft"] || keys["a"];
  const right = keys["arrowright"] || keys["d"];
  const drifting = (keys["shift"] || keys[" "]) && (left || right) && p.speed > 200;
  if (drifting) driftCharge = Math.min(1.6, driftCharge + dt);
  if (wasDrifting && !drifting && driftCharge > 0.45) {
    p.boostT = Math.max(p.boostT, driftCharge * 0.9);
    beep(262, 0.3, "sawtooth", 0.05);
  }
  if (!drifting) driftCharge = 0;
  wasDrifting = drifting;
  const steer = (right ? 1 : 0) - (left ? 1 : 0);
  const target = brake ? 90 : gas ? 452 : 210;
  advanceKart(p, dt, target * (drifting ? 0.94 : 1), steer * (drifting ? 1.7 : 1));
  checkPickups(p); checkBananas(p);
  const leader = Math.max(...raceOrder().map(progress));
  for (const k of G.ai) {
    const gap = leader - progress(k);
    const rubber = clamp(1 + gap / 9000, 0.94, 1.09);
    const targetLat = Math.sin(G.t * 0.55 + k.wob) * 36;
    advanceKart(k, dt, 452 * k.skill * rubber, clamp((targetLat - k.lat) / 60, -1, 1) * 0.8);
    checkPickups(k); checkBananas(k);
  }
  for (const pk of G.pickups) pk.respawn = Math.max(0, pk.respawn - dt);
  for (const b of G.bananas) b.age += dt;
}

const DECOR = (() => {
  srand(2024);
  const out = [];
  let guard = 0;
  while (out.length < 90 && guard++ < 4000) {
    const x = rr(30, W - 30), y = rr(150, H - 26);
    let ok = true;
    for (let i = 0; i < TRACK.pts.length; i += 6) {
      const p = TRACK.pts[i];
      if (Math.hypot(p[0] - x, p[1] - y) < TRACK.half + 44) { ok = false; break; }
    }
    if (ok) out.push({ x, y, s: rr(0.5, 1.05), kind: rnd() });
  }
  return out;
})();
function drawTopKart(k, spin) {
  const p = trackPoint(k.s, k.lat);
  ctx.save(); ctx.translate(p.x, p.y);
  ell(3, 8, 46, 20); ctx.fillStyle = "rgba(4,36,22,0.4)"; ctx.fill();
  ctx.rotate(p.ang + (k.spinT > 0 ? Math.sin(spin * 22) * 0.9 : 0));
  if (k.boostT > 0) flame(-44, 0, 66, 30, k.starT > 0 ? "blue" : "orange");
  for (const [wx, wy] of [[-26, -24], [26, -24], [-26, 24], [26, 24]]) {
    rrPath(wx - 13, wy - 8, 26, 16, 6); ctx.fillStyle = "#141d33"; ctx.fill(); ink(2.6);
  }
  rrPath(-42, -25, 88, 50, 20);
  ctx.fillStyle = vgrad(0, -25, 25, [[0, shade(k.r.kart, 1.5)], [0.5, k.r.kart], [1, k.r.kartD]]);
  ctx.fill(); ink(3.6);
  ctx.fillStyle = "rgba(255,255,255,0.9)"; ctx.fillRect(-40, -5, 84, 10);
  rrPath(-48, -30, 14, 60, 6); ctx.fillStyle = k.r.kartD; ctx.fill(); ink(3);
  circ(30, 0, 13); ctx.fillStyle = "#fff"; ctx.fill(); ink(2.8);
  text(String(k.r.num), 30, 1, 17, INK);
  ctx.restore();
  drawHead(k.r, p.x - Math.cos(p.ang) * 8, p.y - Math.sin(p.ang) * 8 - 6, 25,
           k.spinT > 0 ? "wow" : "determined", 0.4);
  if (k.shieldT > 0) {
    circ(p.x, p.y, 58); ctx.fillStyle = "rgba(90,220,255,0.18)"; ctx.fill();
    ctx.strokeStyle = "rgba(160,240,255,0.95)"; ctx.lineWidth = 4; ctx.stroke();
  }
  if (k.starT > 0) { srand(7); for (let i = 0; i < 6; i++) starShape(p.x + rr(-52, 52), p.y + rr(-52, 30), rr(6, 11), rr(0, 3)); }
  if (k === G.player) {
    poly([[p.x - 13, p.y - 74], [p.x + 13, p.y - 74], [p.x, p.y - 52]]);
    ctx.fillStyle = "#ffd60a"; ctx.fill(); ink(3);
  }
}
function drawRace() {
  ctx.fillStyle = vgrad(0, 0, H, [[0, "#57d93d"], [0.55, "#2fb84f"], [1, "#128a43"]]);
  ctx.fillRect(0, 0, W, H);
  drawSky(1180, 70, false);
  ctx.fillStyle = vgrad(0, 118, H, [[0, "#57d93d"], [0.4, "#2fb84f"], [1, "#128a43"]]);
  ctx.fillRect(0, 118, W, H - 118);
  rainbowArc(640, 470, 430, 0.35);
  cloud(240, 62, 0.8); cloud(700, 48, 0.65);
  // infield pond
  ell(640, 385, 150, 74);
  ctx.fillStyle = rgrad(600, 360, 8, 170, [[0, "#aef3ff"], [1, "#1287d9"]]); ctx.fill(); ink(4);
  ctx.strokeStyle = "rgba(255,255,255,0.8)"; ctx.lineWidth = 3.4;
  ell(640, 385, 96, 44); ctx.stroke(); ell(640, 385, 52, 23); ctx.stroke();
  for (const d of DECOR) {
    if (d.kind < 0.62) pine(d.x, d.y, d.s);
    else if (d.kind < 0.85) leafTree(d.x, d.y, d.s * 0.62, ["#128a43", "#2fbf71", "#8dff9e"]);
    else { circ(d.x, d.y, 7 * d.s); ctx.fillStyle = pick(["#ff5d8f", "#ffd60a", "#ffffff"]); ctx.fill(); }
  }
  // track: kerb, asphalt, centre dashes
  const path = () => {
    ctx.beginPath();
    TRACK.pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]));
    ctx.closePath();
  };
  ctx.lineJoin = "round";
  path(); ctx.strokeStyle = "#f8f9fa"; ctx.lineWidth = TRACK.half * 2 + 22; ctx.stroke();
  path(); ctx.strokeStyle = "#e63946"; ctx.lineWidth = TRACK.half * 2 + 22;
  ctx.setLineDash([44, 44]); ctx.stroke(); ctx.setLineDash([]);
  path(); ctx.strokeStyle = "#3d4457"; ctx.lineWidth = TRACK.half * 2; ctx.stroke();
  path(); ctx.strokeStyle = "rgba(255,255,255,0.14)"; ctx.lineWidth = TRACK.half * 1.5; ctx.stroke();
  path(); ctx.strokeStyle = "#ffd60a"; ctx.lineWidth = 5; ctx.setLineDash([30, 34]); ctx.stroke(); ctx.setLineDash([]);
  // start/finish line
  const sp = trackPoint(0, 0);
  ctx.save(); ctx.translate(sp.x, sp.y); ctx.rotate(sp.ang);
  checkeredStrip(-14, -TRACK.half, 28, TRACK.half * 2, 0);
  ctx.restore();
  for (const pk of G.pickups) {
    if (pk.respawn > 0) continue;
    const p = trackPoint(pk.s, pk.lat);
    itemBox(p.x, p.y - 6 + Math.sin(G.t * 4 + pk.s) * 4, 44, true);
  }
  for (const b of G.bananas) { const p = trackPoint(b.s, b.lat); banana(p.x, p.y, 0.85); }
  const sorted = [G.player, ...G.ai].slice().sort((a, b) => a.s - b.s);
  for (const k of sorted) drawTopKart(k, G.t);
  const order = raceOrder();
  hudTop(order.indexOf(G.player) + 1, clamp(G.player.lap, 1, 3), 3, G.player.item);
  standings(order.map(k => k.r.id), "fox", 1060, 150);
  speedometer(1176, 612, Math.round(G.player.speed * 0.42));
  if (driftCharge > 0.05) {
    rrPath(470, 656, 340, 42, 21); ctx.fillStyle = "rgba(11,30,69,0.94)"; ctx.fill(); ink(4);
    rrPath(482, 666, 316 * clamp(driftCharge / 1.2, 0, 1), 22, 11);
    ctx.fillStyle = driftCharge > 0.9 ? "#19b5fe" : "#fb8500"; ctx.fill();
    text("DRIFT!", 640, 678, 20, "#ffffff", "center", 900, 4);
  }
  if (G.mode === "countdown") {
    const n = Math.ceil(G.count - 0.6);
    bannerRibbon(640, 286, n > 0 ? String(n) : "READY…", 64, "#e63946", "#ffffff");
    pill(390, 392, 500, 46, "rgba(11,30,69,0.94)");
    text("↑ GAS   ←→ STEER   SHIFT DRIFT   X ITEM", 640, 416, 22, "#ffd60a");
  } else if (G.msgT > 0 && G.msg) {
    bannerRibbon(640, 150, G.msg, 48, G.msg === "GO!" ? "#12b76a" : "#e63946", "#ffffff");
  }
  if (G.paused) bannerRibbon(640, 300, "PAUSED — P", 44, "#33415e", "#ffffff");
  text(muted ? "MUTED (M)" : "SOUND ON (M)", 92, 694, 17, "rgba(255,255,255,0.9)", "center", 900, 4);
}
function drawFinish() {
  drawRace();
  ctx.fillStyle = "rgba(6,18,44,0.55)"; ctx.fillRect(0, 0, W, H);
  rrPath(340, 92, 600, 536, 24);
  ctx.fillStyle = vgrad(0, 92, 628, [[0, "rgba(23,58,125,0.98)"], [1, "rgba(11,30,69,0.98)"]]);
  ctx.fill(); ink(5);
  text(G.playerPos === 1 ? "★ YOU WIN! ★" : "FINISHED " + G.playerPos + (G.playerPos === 2 ? "nd" : G.playerPos === 3 ? "rd" : "th"),
       640, 140, 46, "#ffd60a", "center", 900, 6);
  // podium heads
  const pod = [[640, 262, 58, "1"], [478, 306, 46, "2"], [802, 306, 46, "3"]];
  pod.forEach(([px, py, pr, num], i) => {
    rrPath(px - 74, py + pr - 6, 148, 92 - i * 22, 10);
    ctx.fillStyle = ["#f5a623", "#8d9bb3", "#b46a35"][i]; ctx.fill(); ink(4);
    text(num, px, py + pr + 34, 40, "#ffffff", "center", 900, 5);
    drawHead(G.finalOrder[i].r, px, py, pr, "happy", 0.3);
  });
  trophy(640, 196, 0.55);
  G.finalOrder.forEach((k, i) => {
    const ry = 452 + i * 0; // compact single-line summary under podium
    if (i === 0) text(G.finalOrder.map((q, j) => (j + 1) + " " + q.r.name).join("   "),
                      640, 492, 21, "#ffffff");
    void ry;
  });
  pill(470, 532, 340, 52, "#ffd60a");
  text("ENTER — RACE AGAIN", 640, 559, 25, INK);
}
function drawMenu() {
  sceneCover();
  pill(400, 596, 480, 56, "#ffd60a");
  text("ENTER / TAP — START RACE", 640, 625, 27, INK);
  pill(330, 120, 620, 42, "rgba(11,30,69,0.9)");
  text("↑ GAS · ↓ BRAKE · ←→ STEER · SHIFT DRIFT · X ITEM · M MUTE", 640, 142, 20, "#ffffff");
}
/* ---------- boot: shot mode is one exact frame, else the game ---------- */
if (SHOT && SCENES[SHOT]) {
  srand(SEED);
  SCENES[SHOT]();
  document.title = "RAINBOW RIDGE KART GP — " + SHOT;
} else {
  G = null;
  let last = performance.now();
  const frame = now => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!G) drawMenu();
    else if (G.mode === "finish") drawFinish();
    else { update(dt); drawRace(); }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
