
import * as THREE from 'three';

// Wait (briefly) for the web fonts so canvas-baked text uses Geist instead of a fallback.
await Promise.race([
  Promise.all([document.fonts.load('700 60px "Geist"'), document.fonts.load('600 20px "Geist"'), document.fonts.load('700 20px "Geist Mono"'), document.fonts.load('600 16px "Geist Mono"')]).catch(() => {}),
  new Promise(r => setTimeout(r, 2500))
]);

/* ================= helpers ================= */
const canvas = document.getElementById('gl');
const loaderEl = document.getElementById('loader');
const hintEl = document.getElementById('hint');
const hudEl = document.getElementById('hud');
const hudScore = hudEl.querySelector('.score');
const hudMsg = hudEl.querySelector('.msg');
let seed = 1337;
const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const rr = (a, b) => a + rand() * (b - a);
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

function canvasTex(w, h, draw, opts = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = opts.linear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  if (opts.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(opts.repeat[0], opts.repeat[1]); }
  if (opts.nearest) { t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; }
  t.anisotropy = 8;
  t.userData.canvas = c; t.userData.ctx = g;
  return t;
}
/* Sobel a blurred copy of a painted texture into a normal map, so grain and seams
   catch the raking sun. Blurring first is what keeps the speckle from turning the
   whole surface into noise. */
function reliefFrom(canvas, { strength = 2.6, blur = 1.2, size = 1024 } = {}) {
  const src = document.createElement('canvas'); src.width = src.height = size;
  const sc = src.getContext('2d');
  if (blur > 0) sc.filter = `blur(${blur}px)`;
  sc.drawImage(canvas, 0, 0, size, size);
  sc.filter = 'none';
  const d = sc.getImageData(0, 0, size, size).data;
  const lum = new Float32Array(size * size);
  for (let i = 0, j = 0; i < d.length; i += 4, j++) lum[j] = (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) / 255;
  const out = document.createElement('canvas'); out.width = out.height = size;
  const oc = out.getContext('2d'); const img = oc.createImageData(size, size);
  const at = (x, y) => lum[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const gx = (at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1)) - (at(x - 1, y - 1) + 2 * at(x - 1, y) + at(x - 1, y + 1));
    const gy = (at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1)) - (at(x - 1, y - 1) + 2 * at(x, y - 1) + at(x + 1, y - 1));
    let nx = -gx * strength, ny = -gy * strength, nz = 1;
    const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    const k = (y * size + x) * 4;
    img.data[k] = (nx * 0.5 + 0.5) * 255; img.data[k + 1] = (ny * 0.5 + 0.5) * 255;
    img.data[k + 2] = (nz * 0.5 + 0.5) * 255; img.data[k + 3] = 255;
  }
  oc.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(out);
  t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
}
function speckle(g, w, h, n, colors, r = 1.2) {
  for (let i = 0; i < n; i++) { g.fillStyle = colors[(rand() * colors.length) | 0]; const s = r * (0.5 + rand()); g.fillRect(rand() * w, rand() * h, s, s); }
}
const std = (o) => new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.9, metalness: 0 }, o));
const basic = (o) => new THREE.MeshBasicMaterial(o);
const scene = new THREE.Scene();
function add(mesh, parent) { (parent || scene).add(mesh); mesh.castShadow = true; mesh.receiveShadow = true; return mesh; }
function box(w, h, d, mat, x = 0, y = 0, z = 0, parent) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); return add(m, parent); }
function plane(w, h, mat, x, y, z, parent) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(x, y, z); return add(m, parent); }
function sphere(r, mat, x, y, z, parent, ws = 24, hs = 18) { const m = new THREE.Mesh(new THREE.SphereGeometry(r, ws, hs), mat); m.position.set(x, y, z); return add(m, parent); }
function cyl(rt, rb, h, mat, x, y, z, parent, seg = 20) { const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat); m.position.set(x, y, z); return add(m, parent); }
function roundedBoxGeo(w, h, d, r, seg = 3) {
  r = Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001);
  const iw = w - 2 * r, ih = h - 2 * r, x = -iw / 2, y = -ih / 2;
  const sh = new THREE.Shape(); const cr = Math.min(r, iw / 2, ih / 2) * 0.999;
  sh.moveTo(x + cr, y); sh.lineTo(x + iw - cr, y); sh.quadraticCurveTo(x + iw, y, x + iw, y + cr); sh.lineTo(x + iw, y + ih - cr); sh.quadraticCurveTo(x + iw, y + ih, x + iw - cr, y + ih); sh.lineTo(x + cr, y + ih); sh.quadraticCurveTo(x, y + ih, x, y + ih - cr); sh.lineTo(x, y + cr); sh.quadraticCurveTo(x, y, x + cr, y);
  const g = new THREE.ExtrudeGeometry(sh, { depth: Math.max(0.001, d - 2 * r), bevelEnabled: true, bevelThickness: r, bevelSize: r, bevelSegments: seg, curveSegments: seg * 2 });
  g.center(); g.computeVertexNormals(); return g;
}
function rbox(w, h, d, r, mat, x = 0, y = 0, z = 0, parent, seg = 3) { const m = new THREE.Mesh(roundedBoxGeo(w, h, d, r, seg), mat); m.position.set(x, y, z); return add(m, parent); }
const UP = new THREE.Vector3(0, 1, 0);
function limb(r, a, b, mat, parent, caps = 6, rad = 16) {
  const d = b.clone().sub(a); const len = d.length();
  const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, Math.max(0.005, len - r), caps, rad), mat);
  m.position.copy(a).add(b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(UP, d.normalize());
  return add(m, parent);
}

/* ================= renderer / post ================= */
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.28; // brightened Dec 29, 2026 (Nishant: room felt dark)
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
let DPR = Math.min(window.devicePixelRatio || 1, 1.5);   // 1.5x on retina: the VHS pass + MSAA are fill-bound; the loop steps down further if frames run long

scene.background = new THREE.Color(0xb9b09d);
scene.fog = new THREE.FogExp2(0xb9b09d, 0.014);
const camera = new THREE.PerspectiveCamera(55, 1.6, 0.1, 80);

const rt = new THREE.WebGLRenderTarget(2, 2, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, type: THREE.HalfFloatType, depthBuffer: true, stencilBuffer: false, samples: 2 });
const postScene = new THREE.Scene();
const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
// Clean 1:1 post pass — crystal-clear visuals for kids, zero jitter, zero glitch noise
const VHS = { speed: 0, wave: 0, jitter: 0, crease: 0, switching: 0, switchingHeight: 0, bloom: 0, aberration: 0, acBeat: 0, grain: 0, scanlines: 0, vignette: 0, barrel: 0, saturation: 1, exposure: 1 };
window.VHS = VHS;
const postMat = new THREE.ShaderMaterial({
  uniforms: {
    tDiffuse: { value: rt.texture },
    uRes: { value: new THREE.Vector2(2, 2) },
    uFade: { value: 0 }
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uFade;
    varying vec2 vUv;
    void main(){
      vec3 col = texture2D(tDiffuse, vUv).rgb * uFade;
      gl_FragColor = vec4(col, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
});
function syncVHS(dt) {}
postScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), postMat));

/* ================= textures ================= */
const woodTex = canvasTex(512, 1024, (g, w, h) => {
  g.fillStyle = '#5b3d27'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 160; i++) { const x = rand() * w; g.fillStyle = rand() < 0.5 ? 'rgba(40,24,12,0.35)' : 'rgba(150,100,60,0.22)'; g.fillRect(x, 0, rr(1, 9), h); }
  speckle(g, w, h, 6000, ['rgba(20,12,6,0.5)', 'rgba(170,120,80,0.3)'], 1.6);
}, { repeat: [1, 1] });
const woodDarkTex = canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = '#3a2718'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 120; i++) { const x = rand() * w; g.fillStyle = rand() < 0.5 ? 'rgba(20,12,6,0.4)' : 'rgba(120,80,50,0.18)'; g.fillRect(x, 0, rr(1, 7), h); }
}, { repeat: [3, 3] });
/* ---- oak boarding. Painted as strokes rather than per-pixel noise so a 2048px
   tile costs milliseconds, then tiled 4x across the room and given a derived
   normal + roughness so the sun rakes across the grain. ---- */
function paintBoards(g, w, h, opt) {
  const { rows, base, spread, seam, ringAlpha, fleck } = opt;
  const RH = h / rows;
  // strokes that leave the tile are redrawn on the other side so it tiles across x
  const wrapPath = (draw) => { draw(0); draw(-w); draw(w); };
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let r = 0; r < rows; r++) {
    const y0 = r * RH, tone = rr(-spread, spread), warm = rr(-6, 10);
    g.fillStyle = `rgb(${base_r + tone + warm},${base_g + tone * 0.82},${base_b + tone * 0.6})`;
    g.fillRect(0, y0, w, RH);
    // cathedral figure: nested arcs sweeping down the board
    const arcs = 2 + ((rand() * 3) | 0);
    for (let a = 0; a < arcs; a++) {
      const cx = rand() * w, span = rr(w * 0.16, w * 0.55), lift = rr(RH * 0.25, RH * 0.95);
      for (let k = 0; k < 9; k++) {
        const t = k / 8, yy = y0 + RH * 0.5 + (t - 0.5) * RH * 0.9;
        g.strokeStyle = `rgba(${ring_r},${ring_g},${ring_b},${(ringAlpha * (0.35 + 0.65 * (1 - Math.abs(t - 0.5) * 2))).toFixed(3)})`;
        g.lineWidth = rr(1.0, 3.4);
        wrapPath((ox) => {
          g.beginPath();
          g.moveTo(cx - span / 2 + ox, yy);
          g.quadraticCurveTo(cx + ox, yy - lift * (1 - Math.abs(t - 0.5) * 1.4), cx + span / 2 + ox, yy);
          g.stroke();
        });
      }
    }
    // fine straight grain
    for (let n = 0; n < 150; n++) {
      const yy = y0 + rand() * RH;
      g.strokeStyle = rand() < 0.68 ? `rgba(${ring_r},${ring_g},${ring_b},${(0.05 + rand() * 0.16).toFixed(3)})`
                                    : `rgba(240,220,190,${(0.04 + rand() * 0.12).toFixed(3)})`;
      g.lineWidth = rr(0.6, 1.9);
      const x0 = rand() * w, len = rr(w * 0.1, w * 0.6);
      wrapPath((ox) => { g.beginPath(); g.moveTo(x0 + ox, yy);
        g.bezierCurveTo(x0 + len * 0.34 + ox, yy + rr(-2, 2), x0 + len * 0.68 + ox, yy + rr(-2, 2), x0 + len + ox, yy + rr(-1, 1)); g.stroke(); });
    }
    // medullary ray fleck: short pale slashes across the grain
    for (let n = 0; n < fleck; n++) {
      g.fillStyle = `rgba(246,230,204,${(0.05 + rand() * 0.13).toFixed(3)})`;
      g.save(); g.translate(rand() * w, y0 + rand() * RH); g.rotate(rr(-0.16, 0.16));
      g.fillRect(0, 0, rr(6, 30), rr(0.8, 2.2)); g.restore();
    }
    if (rand() < 0.28) {                                   // a knot every few boards
      const kx = rand() * w, ky = y0 + RH * rr(0.3, 0.7), kr = rr(2.5, 6);
      const gr = g.createRadialGradient(kx, ky, 0, kx, ky, kr * 3);
      gr.addColorStop(0, 'rgba(64,38,16,0.8)'); gr.addColorStop(0.5, 'rgba(96,62,30,0.35)'); gr.addColorStop(1, 'rgba(96,62,30,0)');
      g.fillStyle = gr; g.beginPath(); g.ellipse(kx, ky, kr * 3, kr * 1.4, 0, 0, 6.3); g.fill();
    }
    // butt joints, staggered board to board
    for (let bx = rand() * w; bx < w; bx += rr(w * 0.3, w * 0.75)) {
      g.fillStyle = 'rgba(52,32,14,0.55)'; g.fillRect(bx, y0 + 1, 1.8, RH - 2);
      g.fillStyle = 'rgba(255,238,212,0.10)'; g.fillRect(bx + 1.8, y0 + 1, 1.2, RH - 2);
    }
    // the bevel that makes each board read as a separate piece of timber
    g.fillStyle = `rgba(255,240,214,0.13)`; g.fillRect(0, y0 + 1, w, 1.6);
    g.fillStyle = seam; g.fillRect(0, y0 + RH - 2.2, w, 2.2);
  }
}
let base_r = 176, base_g = 136, base_b = 92, ring_r = 104, ring_g = 68, ring_b = 32;
const floorTex = canvasTex(2048, 2048, (g, w, h) => {
  paintBoards(g, w, h, { rows: 40, base: '#b0885c', spread: 15, seam: 'rgba(58,36,16,0.6)', ringAlpha: 0.2, fleck: 90 });
  // a walked-in patina along the route between the stairs and the screens
  for (let n = 0; n < 26; n++) {
    const cx = rand() * w, cy = rand() * h, rx = rr(90, 320), ry = rr(60, 200);
    const gr = g.createRadialGradient(cx, cy, 0, cx, cy, rx);
    gr.addColorStop(0, `rgba(96,68,38,${(0.05 + rand() * 0.06).toFixed(3)})`); gr.addColorStop(1, 'rgba(96,68,38,0)');
    g.fillStyle = gr; g.save(); g.translate(cx, cy); g.scale(1, ry / rx); g.beginPath(); g.arc(0, 0, rx, 0, 6.3); g.fill(); g.restore();
  }
}, { repeat: [4, 4] });
const floorNormal = reliefFrom(floorTex.userData.canvas, { strength: 2.2, blur: 1.1, size: 1024 });
floorNormal.repeat.set(4, 4);
const floorRough = canvasTex(1024, 1024, (g, w, h) => {
  g.drawImage(floorTex.userData.canvas, 0, 0, w, h);
  g.globalCompositeOperation = 'saturation'; g.fillStyle = '#808080'; g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'source-over';
  g.fillStyle = 'rgba(150,150,150,0.55)'; g.fillRect(0, 0, w, h);   // lift into the satin range
}, { repeat: [4, 4], linear: true });

/* ---- tatami sheet for the screen room: mats laid in a proper six-mat grid ---- */
const tatamiTex = canvasTex(2048, 1024, (g, w, h) => {
  g.fillStyle = '#8f8248'; g.fillRect(0, 0, w, h);
  const mat = (x, y, mw, mh) => {
    g.save(); g.translate(x, y);
    g.fillStyle = '#c3bd7e'; g.fillRect(0, 0, mw, mh);
    const along = mw >= mh;                                  // weave runs the long way
    g.strokeStyle = 'rgba(146,138,84,0.55)'; g.lineWidth = 1.3;
    if (along) for (let yy = 3; yy < mh; yy += 5) { g.beginPath(); g.moveTo(0, yy); g.lineTo(mw, yy); g.stroke(); }
    else for (let xx = 3; xx < mw; xx += 5) { g.beginPath(); g.moveTo(xx, 0); g.lineTo(xx, mh); g.stroke(); }
    for (let n = 0; n < 900; n++) {
      g.fillStyle = `rgba(${rand() < 0.5 ? '112,104,58' : '218,212,160'},${(rand() * 0.18).toFixed(3)})`;
      g.fillRect(rand() * mw, rand() * mh, along ? rr(4, 22) : 1.4, along ? 1.4 : rr(4, 22));
    }
    const hb = Math.max(7, Math.min(mw, mh) * 0.055);        // heri: dark cloth on the long edges
    g.fillStyle = '#26303c';
    if (along) { g.fillRect(0, 0, mw, hb); g.fillRect(0, mh - hb, mw, hb); }
    else { g.fillRect(0, 0, hb, mh); g.fillRect(mw - hb, 0, hb, mh); }
    g.strokeStyle = 'rgba(30,24,10,0.6)'; g.lineWidth = 2.5; g.strokeRect(1, 1, mw - 2, mh - 2);
    g.restore();
  };
  /* the classic six-mat setting: no four corners ever meet */
  const U = w / 3;                 // one mat is 2 x 1 units
  const H = h / 2;
  mat(0, 0, U, H); mat(0, H, U, H);
  mat(U, 0, U * 2, H * 0.5); mat(U, H * 0.5, U * 2, H * 0.5);
  mat(U, H, U * 2, H * 0.5); mat(U, H * 1.5, U * 2, H * 0.5);
});
const stepTex = canvasTex(1024, 1024, (g, w, h) => {
  /* keyaki tread: one board per step, grain across the run */
  g.fillStyle = '#b58c56'; g.fillRect(0, 0, w, h);
  for (let n = 0; n < 1400; n++) {
    g.strokeStyle = rand() < 0.68 ? `rgba(96,62,30,${(0.08 + rand() * 0.26).toFixed(3)})`
                                  : `rgba(240,214,170,${(0.06 + rand() * 0.2).toFixed(3)})`;
    g.lineWidth = rr(0.8, 3.2);
    const y = rand() * h, x0 = rand() * w, len = rr(w * 0.2, w);
    g.beginPath(); g.moveTo(x0, y);
    g.bezierCurveTo(x0 + len * 0.35, y + rr(-4, 4), x0 + len * 0.7, y + rr(-4, 4), x0 + len, y + rr(-2, 2));
    g.stroke();
  }
  g.fillStyle = 'rgba(70,45,22,0.32)'; g.fillRect(0, h - 5, w, 5);
}, { repeat: [2, 2] });
/* shoji: washi paper on a kumiko lattice, lit from behind */
const shojiTex = canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = '#f3ece0'; g.fillRect(0, 0, w, h);
  for (let n = 0; n < 4000; n++) { g.fillStyle = `rgba(200,186,162,${(rand() * 0.10).toFixed(3)})`; g.fillRect(rand() * w, rand() * h, rr(2, 14), 1); }
  g.fillStyle = '#4a3524';
  const cols = 4, rows = 6, t = 7;
  for (let i = 0; i <= cols; i++) g.fillRect(Math.min(i * w / cols, w - t), 0, t, h);
  for (let j = 0; j <= rows; j++) g.fillRect(0, Math.min(j * h / rows, h - t), w, t);
});
/* jurakukabe: the warm earthen plaster of a Kyoto interior */
const plasterTex = canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = '#c2b096'; g.fillRect(0, 0, w, h);
  for (let n = 0; n < 9000; n++) {
    const a = (rand() * 0.14).toFixed(3);
    g.fillStyle = rand() < 0.5 ? `rgba(150,132,106,${a})` : `rgba(220,208,188,${a})`;
    g.fillRect(rand() * w, rand() * h, rr(3, 26), rr(2, 12));
  }
  for (let n = 0; n < 1400; n++) { g.fillStyle = `rgba(110,92,66,${(rand() * 0.3).toFixed(3)})`; g.fillRect(rand() * w, rand() * h, 2, 2); }
}, { repeat: [4, 2] });
const meshTex = canvasTex(256, 256, (g, w, h) => {
  g.clearRect(0, 0, w, h); g.strokeStyle = 'rgba(200,200,200,0.95)'; g.lineWidth = 4;
  g.beginPath();
  for (let i = -1; i <= 2; i++) { g.moveTo(i * w, 0); g.lineTo((i + 1) * w, h); g.moveTo(i * w, h); g.lineTo((i + 1) * w, 0); }
  g.stroke();
}, { repeat: [10, 15] });
const glowTex = canvasTex(64, 128, (g, w, h) => {
  const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#e6ad74'); gr.addColorStop(0.1, '#7a5030'); gr.addColorStop(0.42, '#22150c'); gr.addColorStop(1, '#100904');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
});
const softTex = canvasTex(256, 256, (g, w, h) => {
  const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
});
const neonTex = canvasTex(2048, 512, (g, w, h) => {
  g.clearRect(0, 0, w, h);
  g.font = '700 300px "Geist", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineJoin = 'round'; g.lineCap = 'round';
  // Reduced brightness: crisp, warm amber/white glass neon tubing without blinding bloom
  g.shadowColor = 'rgba(255, 230, 180, 0.45)'; g.shadowBlur = 18;
  g.strokeStyle = 'rgba(255, 245, 225, 0.9)'; g.lineWidth = 8; g.strokeText('vihaan.', w / 2, h / 2 + 8);
  g.shadowBlur = 0; g.strokeStyle = '#ffffff'; g.lineWidth = 3.5; g.strokeText('vihaan.', w / 2, h / 2 + 8);
});
const neonOffTex = canvasTex(2048, 512, (g, w, h) => {
  g.clearRect(0, 0, w, h);
  g.font = '700 300px "Geist", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineJoin = 'round'; g.lineCap = 'round';
  // Realistic unlit neon glass tubing: dark translucent glass with subtle specular highlight
  g.shadowBlur = 0;
  g.strokeStyle = 'rgba(28, 25, 22, 0.8)'; g.lineWidth = 8.5; g.strokeText('vihaan.', w / 2, h / 2 + 8);
  g.strokeStyle = 'rgba(110, 100, 90, 0.4)'; g.lineWidth = 2.5; g.strokeText('vihaan.', w / 2, h / 2 + 6);
});
const marqueeTex = canvasTex(1024, 256, (g, w, h) => { g.fillStyle = '#0c0504'; g.fillRect(0, 0, w, h); });
const MARQUEE_SUBS = {
  defender: 'D E F E N D E R',
  pacman: 'P A C - V I H A A N',
  dino: 'D I N O   J U M P',
  breakout: 'B R I C K   B R E A K E R',
  snake: 'C Y B E R   S N A K E'
};
function drawMarquee(t) {
  const g = marqueeTex.userData.ctx, w = 1024, h = 256;
  g.fillStyle = '#12060a'; g.fillRect(0, 0, w, h);
  const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#2a0a06'); gr.addColorStop(0.5, '#4a1408'); gr.addColorStop(1, '#2a0a06'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(255,90,20,0.35)'; g.lineWidth = 2; for (let x = -200; x < w + 200; x += 46) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + 120, 0); g.stroke(); }
  g.font = '700 132px "Geist", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.shadowColor = '#ff3a00'; g.shadowBlur = 40; g.fillStyle = '#ff4d1a'; g.fillText('VIHAAN', w / 2, h / 2 + 6);
  g.shadowBlur = 0; g.fillStyle = '#ffd8c4'; g.fillText('VIHAAN', w / 2, h / 2 + 6);
  // (the travelling light sweep was removed — static marquee, Dec 29, 2026)
  const sub = (typeof game !== 'undefined' && MARQUEE_SUBS[game.activeGame]) || 'D E F E N D E R';
  g.font = '600 22px "Geist Mono", monospace'; g.fillStyle = 'rgba(255,200,170,0.85)'; g.fillText(sub, w / 2, h - 30);
  marqueeTex.needsUpdate = true;
}
const backboardTex = canvasTex(1024, 768, (g, w, h) => {
  g.clearRect(0, 0, w, h);
  g.beginPath(); g.moveTo(80, 120); g.quadraticCurveTo(512, -56, 944, 120); g.lineTo(944, 520); g.quadraticCurveTo(512, 840, 80, 520); g.closePath();
  g.fillStyle = 'rgba(20,20,20,0.82)'; g.fill(); g.lineWidth = 18; g.strokeStyle = '#d0d0d0'; g.stroke();
  g.fillStyle = '#ff5a12'; g.beginPath(); g.arc(512, 224, 86, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#3a1a08'; g.lineWidth = 8; g.beginPath(); g.moveTo(426, 224); g.lineTo(598, 224); g.moveTo(512, 138); g.lineTo(512, 310); g.stroke();
  g.font = '700 104px "Geist", Arial, sans-serif'; g.textAlign = 'right'; g.textBaseline = 'middle'; g.fillStyle = '#e8e8e8'; g.strokeStyle = '#000'; g.lineWidth = 20; g.lineJoin = 'round';
  g.font = '700 86px "Geist", Arial, sans-serif'; g.strokeText('VIHAAN', 416, 232); g.fillText('VIHAAN', 416, 232); g.font = '700 104px "Geist", Arial, sans-serif'; g.textAlign = 'left'; g.strokeText('SHOT!', 612, 232); g.fillText('SHOT!', 612, 232);
  g.strokeStyle = '#e0e0e0'; g.lineWidth = 12; g.strokeRect(384, 368, 256, 200);
});
/* The board's home message. Painted by paintTickerText like everything
   else on the board: LEFT-justified, wrapped onto 2 lines when long -
   the board never scrolls and never truncates with an ellipsis
   (Nishant, Dec 29, 2026). */
const TICKER_HOME_MSG = 'VIHAAN\'S WORLD   ///   CHESS PLAYER · LEGO BUILDER · CREATOR   ///   32+ LEGO BUILDS · 9-BOAT NAVAL FLEET · HOGWARTS CASTLE · MILLENNIUM FALCON · EIFFEL TOWER   ///   USCF 811 · LICHESS 1687   ///   5 PLAYABLE ARCADE GAMES';
function paintTickerText(g, text, w, h) {
  g.fillStyle = '#fff'; g.textAlign = 'left'; g.textBaseline = 'middle';
  const maxW = w - 48, x0 = 24;
  const wrap = (size) => {
    g.font = '700 ' + size + 'px "Geist Mono", monospace';
    const lines = [''];
    for (const word of text.split(/\s+/).filter(Boolean)) {
      const cur = lines[lines.length - 1];
      const trial = cur ? cur + ' ' + word : word;
      if (g.measureText(trial).width <= maxW || !cur) lines[lines.length - 1] = trial;
      else lines.push(word);
    }
    return lines;
  };
  let size = 44, lines = wrap(size);
  while (size > 16 && (lines.length > 2 || lines.some((l) => g.measureText(l).width > maxW))) { size -= 2; lines = wrap(size); }
  if (lines.length > 2) { // unreachable for the board's real texts; stay inside the board regardless
    lines = [lines[0], lines.slice(1).join(' ')];
    while (lines[1].length > 4 && g.measureText(lines[1] + '…').width > maxW) lines[1] = lines[1].slice(0, -1);
    lines[1] += '…';
  }
  if (lines.length === 1) g.fillText(lines[0], x0, h / 2 + 2);
  else { g.fillText(lines[0], x0, h * 0.27 + 2); g.fillText(lines[1], x0, h * 0.73 + 2); }
}
const tickerTex = canvasTex(2048, 64, (g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); }, { nearest: true, repeat: [1, 1] });
const tickerMask = document.createElement('canvas'); tickerMask.width = 2048; tickerMask.height = 64;
{ const g = tickerMask.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 2048, 64); g.fillStyle = '#fff'; for (let y = 4; y < 64; y += 8) for (let x = 4; x < 2048; x += 8) { g.beginPath(); g.arc(x, y, 3, 0, Math.PI * 2); g.fill(); } }
/* Now-playing state, polled from the Studio bridge (items 4/6/8,
   Nishant, Dec 29, 2026). Off-home the poll fails silently and this
   stays empty: the board and the speaker keep their still faces. */
let npState = { loaded: false, isPlaying: false, trackId: null, name: null, artists: null, progressMs: null, durationMs: null, fetchedAt: 0 };
let npFailCount = 0;
function lyricMeta() {
  const L = window.WORLD_LYRICS || {};
  return (npState.trackId && L[npState.trackId]) || null;
}
function cleanSongName(n) {
  return (n || '').replace(/\s*\((?:from|feat)[^)]*\)\s*$/i, '').replace(/\s*-\s*From\s+"[^"]*"\s*$/i, '').trim();
}
function boardSongText() {
  const meta = lyricMeta();
  const name = (meta ? meta.title : cleanSongName(npState.name)).toUpperCase();
  const artist = (meta ? meta.artist : (npState.artists || '')).toUpperCase();
  return '♪ ' + name + (artist ? ' — ' + artist : '');
}
function drawTicker() {
  const g = tickerTex.userData.ctx, w = 2048, h = 64;
  g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
  if (typeof state !== 'undefined' && state.mode === 'hoop') {
    paintTickerText(g, `VIHAAN  ·  SCORE ${ball.score}  ·  SHOTS ${ball.shots}`, w, h);
  } else if (npState.loaded && npState.isPlaying) {
    // The song line: left-justified, wraps to 2 lines when long -
    // the board NEVER scrolls and never ellipsizes a name away.
    paintTickerText(g, boardSongText(), w, h);
  } else {
    paintTickerText(g, TICKER_HOME_MSG, w, h);
  }
  g.globalCompositeOperation = 'multiply'; g.drawImage(tickerMask, 0, 0); g.globalCompositeOperation = 'source-over';
  tickerTex.needsUpdate = true;
}
/* The LED board and the arcade marquee are redrawn ONLY when what they
   show actually changes (item 1): no per-frame redraws, no scrolling,
   no cycling. Playback, hoop score and arcade game changes are events,
   not clocks - they swap the content once and it stays put. */
let boardSig = '__boot__';
function refreshBoards() {
  const song = npState.loaded && npState.isPlaying ? boardSongText() : '';
  const sig = (typeof state !== 'undefined' && state.mode === 'hoop')
    ? 'hoop:' + ball.score + ':' + ball.shots
    : song ? 'song:' + song
    : 'home:' + ((typeof game !== 'undefined' && game.activeGame) || '');
  if (sig === boardSig) return;
  boardSig = sig;
  drawMarquee(0);
  drawTicker();
}
const phoneTex = canvasTex(64, 128, (g, w, h) => { g.fillStyle = '#0b0f1a'; g.fillRect(0, 0, w, h); }, { nearest: true });
function drawPhone(t) {
  const g = phoneTex.userData.ctx, w = 64, h = 128;
  g.fillStyle = '#0d1b3a'; g.fillRect(0, 0, w, h);
  // mini chessboard on top half
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
    g.fillStyle = (r + c) % 2 === 0 ? '#ffd500' : '#1e50c8';
    g.fillRect(8 + c * 12, 14 + r * 12, 12, 12);
  }
  const kx = 8 + (Math.floor(t * 1.5) % 4) * 12 + 3, ky = 14 + (Math.floor(t * 0.9) % 4) * 12 + 3;
  g.fillStyle = '#e3000b'; g.fillRect(kx, ky, 6, 6);
  // scrolling LEGO brick cards on bottom half
  const cols = ['#e3000b', '#ffd500', '#1e50c8', '#3ad17a'];
  for (let i = 0; i < 3; i++) {
    const y = 68 + i * 18;
    g.fillStyle = cols[(i + Math.floor(t)) % cols.length];
    g.fillRect(8, y, 48, 13);
  }
  g.fillStyle = '#091226'; g.fillRect(0, 0, w, 10); g.fillStyle = '#ffd500'; g.fillRect(22, 3, 20, 3);
  phoneTex.needsUpdate = true;
}
drawPhone(0); // one still frame — the phone screen no longer animates (Dec 29, 2026)
const laminateTex = canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = '#111111'; g.fillRect(0, 0, w, h);
  speckle(g, w, h, 30000, ['#161616', '#0c0c0c', '#191919', '#0e0e0e'], 1.6);
  g.fillStyle = 'rgba(255,255,255,0.02)'; for (let y = 0; y < h; y += 3) g.fillRect(0, y, w, 1);
}, { repeat: [2, 2] });
const sideArtTex = canvasTex(1024, 2048, (g, w, h) => {
  // u = depth (0 = back, 1 = front), v = height (canvas y flipped: top of canvas = top of cabinet)
  g.fillStyle = '#0f0f0f'; g.fillRect(0, 0, w, h);
  speckle(g, w, h, 60000, ['#141414', '#0a0a0a', '#181818'], 1.8);
  g.save(); g.translate(0, h); g.scale(1, -1); // now y up, matches UV v
  const band = (x0, y0, x1, y1, wdt, col) => { g.strokeStyle = col; g.lineWidth = wdt; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };
  band(w * 0.05, 0, w * 0.95, h * 0.62, 150, '#ff4d00');
  band(w * 0.05, -h * 0.12, w * 0.95, h * 0.5, 22, '#ffffff');
  band(w * 0.05, h * 0.16, w * 0.95, h * 0.78, 10, 'rgba(255,255,255,0.35)');
  g.fillStyle = '#ff4d00'; g.beginPath(); g.moveTo(w * 0.3, h * 0.82); g.lineTo(w * 0.42, h * 0.98); g.lineTo(w * 0.18, h * 0.98); g.closePath(); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.8)'; g.beginPath(); g.moveTo(w * 0.62, h * 0.86); g.lineTo(w * 0.7, h * 0.97); g.lineTo(w * 0.54, h * 0.97); g.closePath(); g.fill();
  g.restore();
  // vertical brand text along the back edge (drawn in canvas space; text reads bottom-to-top)
  g.save(); g.translate(150, h * 0.62); g.rotate(-Math.PI / 2);
  g.font = '700 190px "Geist", Arial, sans-serif'; g.textBaseline = 'middle'; g.textAlign = 'center';
  g.fillStyle = '#ffffff'; g.fillText('VIHAAN', 0, 0);
  g.font = '700 74px "Geist Mono", monospace'; g.fillStyle = '#ff4d00'; g.fillText('D E F E N D E R', 0, 150);
  g.restore();
  g.fillStyle = 'rgba(0,0,0,0.25)'; for (let y = 0; y < h; y += 6) g.fillRect(0, y, w, 2);
});
sideArtTex.repeat.set(1 / 0.91, 1 / 2.06); sideArtTex.offset.set(0.38 / 0.91, 0); sideArtTex.wrapS = sideArtTex.wrapT = THREE.ClampToEdgeWrapping;
const bezelTex = canvasTex(1024, 768, (g, w, h) => {
  g.fillStyle = '#0a0a0a'; g.fillRect(0, 0, w, h);
  speckle(g, w, h, 20000, ['#101010', '#060606'], 1.6);
  g.strokeStyle = '#ff4d00'; g.lineWidth = 6; g.strokeRect(70, 78, w - 140, h - 156);
  g.strokeStyle = 'rgba(255,255,255,0.25)'; g.lineWidth = 2; g.strokeRect(58, 66, w - 116, h - 132);
  g.font = '700 44px "Geist", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ff4d00'; g.fillText('VIHAAN DEFENDER', w / 2, 40);
  g.font = '600 26px "Geist Mono", monospace'; g.fillStyle = '#e6e6e6'; g.fillText('◀ ▶ MOVE      ● FIRE      1 PLAYER      ESC LEAVE', w / 2, h - 40);
  g.fillStyle = '#050505'; g.fillRect(76, 84, w - 152, h - 168);
});
const panelTex = canvasTex(1024, 320, (g, w, h) => {
  g.fillStyle = '#121212'; g.fillRect(0, 0, w, h);
  speckle(g, w, h, 12000, ['#181818', '#0c0c0c'], 1.6);
  g.strokeStyle = 'rgba(255,77,0,0.55)'; g.lineWidth = 3;
  for (let i = 0; i < 6; i++) { g.beginPath(); for (let x = 0; x <= w; x += 8) { const y = h * 0.5 + Math.sin(x * 0.012 + i * 0.8) * (40 + i * 12); if (x === 0) g.moveTo(x, y); else g.lineTo(x, y); } g.stroke(); }
  g.font = '700 30px "Geist Mono", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#e6e6e6';
  g.fillText('MOVE', 190, h - 40); g.fillText('FIRE', 640, h - 40);
  g.font = '700 22px "Geist Mono", monospace'; g.fillStyle = '#ff4d00'; g.fillText('VIHAAN', 370, 28); g.fillStyle = '#e6e6e6'; g.fillText('1 PLAYER', 940, 28);
  g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 2; g.strokeRect(20, 20, w - 40, h - 40);
});
const coinTex = canvasTex(256, 128, (g, w, h) => {
  g.fillStyle = '#1c1c1c'; g.fillRect(0, 0, w, h); g.fillStyle = '#080808'; g.fillRect(70, 30, 20, 50); g.fillRect(166, 30, 20, 50);
  g.fillStyle = '#ff4d00'; g.fillRect(40, 96, w - 80, 4); g.font = '700 16px "Geist Mono", monospace'; g.textAlign = 'center'; g.fillStyle = '#e6e6e6'; g.fillText('INSERT COIN', w / 2, 20);
});
const signTex = canvasTex(512, 768, (g, w, h) => {
  g.clearRect(0, 0, w, h); g.fillStyle = '#e6e6e6';
  g.font = '700 84px "Geist", Arial, sans-serif'; g.fillText('2', 80, 240);
  g.font = '600 18px "Geist", Arial, sans-serif';
  ['LEGO LAB', 'CHESS ROOM', 'TROPHY WALL', '', 'COMIC STUDIO', '2026 GOALS', 'ROOFTOP'].forEach((t, i) => g.fillText(t, 220, 184 + i * 24));
  g.font = '700 84px "Geist", Arial, sans-serif'; g.fillText('1', 80, 500);
  g.font = '600 18px "Geist", Arial, sans-serif';
  ['ARCADE ZONE', 'HOOP COURT', 'ARTS & CRAFTS', '', 'FUN FACTS', 'REWARDS', 'LOBBY'].forEach((t, i) => g.fillText(t, 220, 444 + i * 24));
  g.strokeStyle = '#e6e6e6'; g.lineWidth = 5;
  g.beginPath(); g.moveTo(280, 380); g.lineTo(232, 332); g.moveTo(232, 332); g.lineTo(232, 364); g.moveTo(232, 332); g.lineTo(264, 332); g.stroke();
  g.beginPath(); g.moveTo(224, 636); g.lineTo(280, 636); g.moveTo(260, 616); g.lineTo(280, 636); g.lineTo(260, 656); g.stroke();
});
const posterTex = canvasTex(256, 384, (g, w, h) => {
  g.fillStyle = '#dcdcdc'; g.fillRect(0, 0, w, h); g.fillStyle = '#222';
  for (let i = 0; i < 1500; i++) g.fillRect(rand() * w, 80 + rand() * 220, 3, 3);
  g.fillRect(56, 52, 144, 12); g.fillRect(56, 320, 80, 8);
});
const ballTex = canvasTex(512, 256, (g, w, h) => {
  g.fillStyle = '#e8641c'; g.fillRect(0, 0, w, h);
  speckle(g, w, h, 9000, ['rgba(0,0,0,0.12)', 'rgba(255,255,255,0.08)'], 2);
  g.strokeStyle = '#1a0d06'; g.lineWidth = 7; g.lineCap = 'round';
  g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke();
  for (const x of [0, w / 2, w]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
  g.beginPath(); g.moveTo(w * 0.25, 0); g.quadraticCurveTo(w * 0.05, h / 2, w * 0.25, h); g.stroke();
  g.beginPath(); g.moveTo(w * 0.75, 0); g.quadraticCurveTo(w * 0.95, h / 2, w * 0.75, h); g.stroke();
});

// animated textures
const arcadeTex = canvasTex(512, 384, (g, w, h) => { g.fillStyle = '#100402'; g.fillRect(0, 0, w, h); });
const staticTexA = canvasTex(160, 120, (g, w, h) => { g.fillStyle = '#444'; g.fillRect(0, 0, w, h); }, { nearest: true });
const staticTexB = canvasTex(160, 120, (g, w, h) => { g.fillStyle = '#333'; g.fillRect(0, 0, w, h); }, { nearest: true });
function drawStatic(tex, t, blobs) {
  const g = tex.userData.ctx, w = tex.userData.canvas.width, h = tex.userData.canvas.height;
  const img = g.createImageData(w, h); const d = img.data;
  for (let i = 0; i < w * h; i++) {
    const y = (i / w) | 0;
    let v = Math.random() * 255;
    const band = Math.sin(y * 0.25 + t * 9) * 30 + Math.sin(y * 0.04 - t * 2) * 40;
    v = v * 0.45 + band + 70; v = Math.max(0, Math.min(255, v));
    d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  if (blobs) {
    g.globalAlpha = 0.85;
    for (let k = 0; k < 4; k++) { const x = (Math.sin(t * 0.7 + k * 2.1) * 0.5 + 0.5) * w, y = (Math.cos(t * 0.5 + k * 1.3) * 0.5 + 0.5) * h; const gr = g.createRadialGradient(x, y, 0, x, y, 40); gr.addColorStop(0, k % 2 ? '#f4f4f4' : '#101010'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }
    g.globalAlpha = 1;
  }
  tex.needsUpdate = true;
}

/* ================= materials ================= */
const matWood = std({ map: woodTex, roughness: 0.75, color: 0x9a7d6a });
const matWoodDark = std({ map: woodDarkTex, roughness: 0.85 });
const matFloor = std({ map: floorTex, normalMap: floorNormal, roughnessMap: floorRough, roughness: 1, color: 0xffffff });
matFloor.normalScale.set(0.85, 0.85);
const matTatami = std({ map: tatamiTex, roughness: 0.94 });
const matStep = std({ map: stepTex, roughness: 0.66, color: 0xffffff });
const matShoji = std({ map: shojiTex, roughness: 0.95, emissive: 0xfff0d8, emissiveIntensity: 0.95, emissiveMap: shojiTex });
const matPlaster = std({ map: plasterTex, color: 0xa89882, roughness: 0.98 });
const matTimber = std({ map: woodDarkTex, color: 0x8a6742, roughness: 0.72 });
const matDark = std({ color: 0x3a2a1c, roughness: 0.85 });
const matWall = matPlaster;
const matWallR = std({ map: plasterTex, color: 0xd8cdb8, roughness: 0.98 });
const matMetal = std({ color: 0x0a0a0a, roughness: 0.5, metalness: 0.4 });
const matSteel = std({ color: 0x5a5a5a, roughness: 0.35, metalness: 0.9 });
const matSlab = std({ color: 0x4a3826, roughness: 0.95 });
const matBlack = std({ color: 0x040404, roughness: 1 });
const matCeil = std({ map: woodDarkTex, color: 0x6b4f34, roughness: 0.9 });
const matCab = std({ color: 0x111111, roughness: 0.55 });
const matOrange = basic({ color: 0xff4d00 });
const matGlow = basic({ map: glowTex });
const matWhite = basic({ color: 0xffffff });

/* ================= room ================= */
const floor = plane(34, 34, matFloor, 0, 0, -2); floor.rotation.x = -Math.PI / 2; floor.castShadow = false;
const ceil = plane(44, 44, matCeil, 0, 7.6, -3); ceil.rotation.x = Math.PI / 2; ceil.castShadow = false;
plane(2.2, 8, matWall, -0.6, 3.8, -3.42);
box(1.4, 7.6, 0.6, matWall, 2.95, 3.8, -3.55);
plane(10, 8, matWallR, 8.6, 3.8, -5.85);
const bayL = plane(2.6, 8, matWallR, 3.65, 3.8, -4.65); bayL.rotation.y = Math.PI / 2;
const wallL = plane(24, 8, matWall, -11.6, 3.8, -1); wallL.rotation.y = Math.PI / 2;
const wallR = plane(24, 8, matWallR, 13.6, 3.8, -1); wallR.rotation.y = -Math.PI / 2;
/* Day/night sky surfaces (the east windows + the ceiling sunroof)
   follow the site theme: home-theme.js keeps the choice in
   document.documentElement.dataset.theme ('light' | 'dark') and fires
   a 'themechange' event when it flips. Day = blue sky and sun shafts;
   night = moonroof sky, shafts nearly off. Everything is static - only
   the picture changes when the theme does. */
const skyDayTex = canvasTex(512, 384, (ctx,w,h)=>{const grad=ctx.createLinearGradient(0,0,0,h);grad.addColorStop(0,'#83c9f2');grad.addColorStop(.68,'#d6efff');grad.addColorStop(1,'#f6d7a1');ctx.fillStyle=grad;ctx.fillRect(0,0,w,h);ctx.fillStyle='rgba(255,255,255,.85)';for(const [x,y,r] of [[85,100,30],[175,75,22],[370,125,36]]){ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();ctx.beginPath();ctx.arc(x+r*.7,y+8,r*.8,0,Math.PI*2);ctx.fill();}ctx.fillStyle='#78a96a';ctx.fillRect(0,h*.82,w,h*.18);});
const skyNightTex = canvasTex(512, 384, (ctx, w, h) => {
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#0a0f24'); grad.addColorStop(.62, '#1a2a4d'); grad.addColorStop(1, '#31456b');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 150; i++) { ctx.fillStyle = 'rgba(255,255,255,' + (0.25 + Math.random() * 0.65).toFixed(2) + ')'; ctx.fillRect(Math.random() * w, Math.random() * h * 0.78, 1.8, 1.8); }
  const mg = ctx.createRadialGradient(392, 84, 6, 392, 84, 60);
  mg.addColorStop(0, 'rgba(244,241,222,0.95)'); mg.addColorStop(0.35, 'rgba(220,226,245,0.35)'); mg.addColorStop(1, 'rgba(220,226,245,0)');
  ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(392, 84, 60, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f4f1de'; ctx.beginPath(); ctx.arc(392, 84, 30, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(190,198,220,0.5)'; ctx.beginPath(); ctx.arc(380, 74, 7, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(402, 94, 5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#0d1526'; ctx.fillRect(0, h * .84, w, h * .16);
});
const shaftTex = canvasTex(256, 256, (ctx, w, h) => {
  const gv = ctx.createLinearGradient(0, 0, 0, h);
  gv.addColorStop(0, 'rgba(255,240,210,0.9)'); gv.addColorStop(1, 'rgba(255,240,210,0)');
  ctx.fillStyle = gv; ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = 'destination-in';
  const gh = ctx.createLinearGradient(0, 0, w, 0);
  gh.addColorStop(0, 'rgba(0,0,0,0)'); gh.addColorStop(0.25, 'rgba(0,0,0,1)'); gh.addColorStop(0.75, 'rgba(0,0,0,1)'); gh.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = gh; ctx.fillRect(0, 0, w, h);
});
const skySurfaces = [];
function applySkyTheme() {
  const night = document.documentElement.dataset.theme === 'dark';
  for (const s of skySurfaces) {
    s.mat.map = night ? skyNightTex : skyDayTex; s.mat.needsUpdate = true;
    for (const sh of s.shafts) sh.material.opacity = night ? 0.016 : 0.05;
    if (s.light) s.light.intensity = night ? 0.25 : 0.9;
  }
}
document.addEventListener('themechange', applySkyTheme);
new MutationObserver(applySkyTheme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

/* Two REAL windows on the east wall (Dec 29, 2026, Nishant: "open them
   up"). Before this pass the sky picture faced INTO the wall (rotation
   +PI/2, single-sided), so from the room they read as empty frames.
   Now: bigger openings, the sky facing the room, a glass sheen, cross
   mullions, daylight shafts slanting in, and a warm light each. */
for(const z of [1.8,-2.1]){
  const frame=new THREE.Group();frame.position.set(13.48,5.0,z);scene.add(frame);
  const winMat=new THREE.MeshBasicMaterial({map:skyDayTex,side:THREE.DoubleSide});
  const glass=plane(2.5,2.0,winMat,0,0,0,frame);glass.rotation.y=-Math.PI/2;glass.castShadow=false;
  const sheen=plane(2.5,2.0,new THREE.MeshPhysicalMaterial({color:0xeaf6ff,transparent:true,opacity:0.08,roughness:0.04,metalness:0,clearcoat:1,side:THREE.DoubleSide,depthWrite:false}),-0.05,0,0,frame);sheen.rotation.y=-Math.PI/2;sheen.castShadow=false;
  for(const y of [-1.06,1.06])box(.12,.11,2.7,std({color:0x70472d,roughness:.8}),0,y,0,frame);
  for(const zz of [-1.32,1.32])box(.12,2.2,.11,std({color:0x70472d,roughness:.8}),0,0,zz,frame);
  box(.13,2.05,.06,std({color:0x9a7047,roughness:.78}),0,0,0,frame);
  box(.13,.06,2.55,std({color:0x9a7047,roughness:.78}),0,0,0,frame);
  const sunlight=new THREE.PointLight(0xffdda4,.9,6,2);sunlight.position.set(12.8,5.2,z);scene.add(sunlight);
  const shaftM=new THREE.MeshBasicMaterial({map:shaftTex,transparent:true,opacity:0.05,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide});
  const shaft=plane(3.8,2.1,shaftM,11.9,4.05,z);shaft.rotation.set(0,Math.PI/2,-0.38);shaft.castShadow=false;
  skySurfaces.push({mat:winMat,shafts:[shaft],light:sunlight});
}

/* ---------- the tatami setting under the screens ---------- */
(function tatamiRoom() {
  const x0 = 3.25, x1 = 8.0, z0 = -4.5, z1 = -1.25;         // the bay the CRTs stand in
  const g = new THREE.Group(); scene.add(g);
  const mats = plane(x1 - x0, z1 - z0, matTatami, (x0 + x1) / 2, 0.012, (z0 + z1) / 2, g);
  mats.rotation.x = -Math.PI / 2; mats.castShadow = false; mats.receiveShadow = true;
  /* kamachi: the timber lip that holds the mats and separates them from the boards */
  const T = 0.075, LIP = 0.055;
  box(x1 - x0 + T * 2, LIP, T, matTimber, (x0 + x1) / 2, LIP / 2, z0 - T / 2, g);
  box(x1 - x0 + T * 2, LIP, T, matTimber, (x0 + x1) / 2, LIP / 2, z1 + T / 2, g);
  box(T, LIP, z1 - z0 + T * 2, matTimber, x0 - T / 2, LIP / 2, (z0 + z1) / 2, g);
  box(T, LIP, z1 - z0 + T * 2, matTimber, x1 + T / 2, LIP / 2, (z0 + z1) / 2, g);
})();

/* ---------- shelf wall ---------- */
(function shelves() {
  const g = new THREE.Group(); scene.add(g);
  const x0 = -11.4, x1 = -1.62, y0 = 0.0, y1 = 7.5, z = -3.4, depth = 0.6;
  box(x1 - x0 + 0.2, y1 - y0, 0.12, matWoodDark, (x0 + x1) / 2, (y0 + y1) / 2, z - depth - 0.06, g);
  const cw = 0.815, ch = 0.83;
  const cols = Math.round((x1 - x0) / cw), rows = Math.round((y1 - y0) / ch);
  const divs = new THREE.InstancedMesh(new THREE.BoxGeometry(0.075, y1 - y0, depth), matWood, cols + 1);
  const shelvesM = new THREE.InstancedMesh(new THREE.BoxGeometry(x1 - x0, 0.065, depth), matWood, rows + 1);
  const glows = new THREE.InstancedMesh(new THREE.PlaneGeometry(cw - 0.09, ch - 0.09), matGlow, cols * rows);
  const m = new THREE.Matrix4();
  for (let i = 0; i <= cols; i++) { m.makeTranslation(x0 + i * cw, (y0 + y1) / 2, z - depth / 2); divs.setMatrixAt(i, m); }
  for (let j = 0; j <= rows; j++) { m.makeTranslation((x0 + x1) / 2, y0 + j * ch, z - depth / 2); shelvesM.setMatrixAt(j, m); }
  let k = 0;
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) { m.makeTranslation(x0 + (i + 0.5) * cw, y0 + (j + 0.5) * ch, z - depth + 0.02); glows.setMatrixAt(k++, m); }
  divs.castShadow = divs.receiveShadow = shelvesM.castShadow = shelvesM.receiveShadow = true;
  g.add(divs, shelvesM, glows);
  const items = [[9, 7, 'poster'], [10, 6, 'poster'], [8, 5, 'bag'], [11, 5, 'can'], [9, 4, 'poster'], [11, 7, 'dark'], [7, 8, 'poster'], [6, 6, 'bag'], [7, 4, 'poster'], [5, 7, 'can'], [8, 8, 'can'], [6, 3, 'poster'], [4, 5, 'dark'], [3, 7, 'poster'], [10, 8, 'can'], [11, 4, 'poster']];
  const posterMat = std({ map: posterTex, roughness: 0.8 }), bagMat = std({ color: 0xe48ab8, roughness: 0.6 }), canMat = std({ color: 0xcfcfcf, roughness: 0.4, metalness: 0.5 }), darkMat = std({ color: 0x0b0b0b });
  for (const [i, j, kind] of items) {
    if (i >= cols || j >= rows) continue;
    const cx = x0 + (i + 0.5) * cw, cy = y0 + j * ch + 0.035, cz = z - depth / 2;
    if (kind === 'poster') { const pl = plane(0.34, 0.5, posterMat, cx, cy + 0.3, cz + 0.02); pl.rotation.y = rr(-0.25, 0.25); }
    else if (kind === 'bag') { rbox(0.26, 0.2, 0.14, 0.04, bagMat, cx, cy + 0.12, cz); cyl(0.005, 0.005, 0.12, matSteel, cx, cy + 0.26, cz, undefined, 8).rotation.z = Math.PI / 2; }
    else if (kind === 'can') { cyl(0.07, 0.07, 0.28, canMat, cx, cy + 0.16, cz); }
    else { rbox(0.34, 0.34, 0.24, 0.03, darkMat, cx, cy + 0.19, cz); }
  }
  const bannerTex = canvasTex(256, 1536, (g, w, h) => { g.fillStyle = '#0f0f0f'; g.fillRect(0, 0, w, h); g.save(); g.translate(w / 2, h / 2); g.rotate(-Math.PI / 2); g.font = '700 150px "Geist", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ffffff'; g.fillText('VIHAAN', 0, 0); g.restore(); g.fillStyle = '#ff4d00'; g.fillRect(20, 40, w - 40, 6); g.fillRect(20, h - 46, w - 40, 6); });
  const banner = plane(0.4, 2.4, std({ map: bannerTex, roughness: 0.6 }), -4.05, 6.1, z - depth + 0.12); banner.rotation.y = 0.04;
})();
// Gentle shelf plaque: progress is welcome here, with no countdown or score pressure.
const progressPlaqueTex=canvasTex(512,160,(ctx,w,h)=>{ctx.fillStyle='#2b2119';ctx.fillRect(0,0,w,h);ctx.strokeStyle='#d6ad68';ctx.lineWidth=8;ctx.strokeRect(8,8,w-16,h-16);ctx.fillStyle='#ffe3a3';ctx.textAlign='center';ctx.font='bold 30px Arial';ctx.fillText('PRACTICE MAKES PROGRESS',w/2,66);ctx.font='22px Arial';ctx.fillText('Your next trophy story starts here',w/2,112);});
const progressPlaque=plane(1.75,.55,new THREE.MeshBasicMaterial({map:progressPlaqueTex}),-4.6,1.15,-2.78);
const plaqueGlow=new THREE.PointLight(0xffca72,.55,2.6,2);plaqueGlow.position.set(-4.6,1.4,-2.3);scene.add(plaqueGlow);

const walkableMeshes = [floor];
let mezzSlabMesh = null, galleryMesh = null;
/* ---------- stairs ---------- */
const RISE = 0.265, RUN = 0.6, STEPS = 14, X_BOTTOM = 0.0, Z0 = -2.7, Z1 = -0.45, BASE = 0.39;
const STEP_TOP = (i) => BASE + i * RISE;   // tread height of step i (0 = bottom plinth)
(function stairs() {
  /* Built as carpentry rather than extruded: a pair of inclined stringers carrying
     tread boards, with the riser boards set back so every tread throws its own
     shadow line. Nothing is a solid wedge, so you can see through the flight. */
  const matTread = std({ map: stepTex, color: 0xf2dfc2, roughness: 0.56 });
  const matStringer = std({ map: stepTex, color: 0xa07f56, roughness: 0.8 });
  const matRiserB = std({ map: stepTex, color: 0xb08a5c, roughness: 0.82 });
  const nosing = std({ color: 0x4b3520, roughness: 0.7 });
  const TREAD = 0.058, SETBACK = 0.055, SW = 0.085, OVER = 0.032;
  const len = STEPS * RUN, ang = Math.atan2(RISE, RUN);
  const diag = Math.hypot(len, STEPS * RISE);
  // the two stringers the whole flight sits on
  for (const zz of [Z0 + SW / 2 + 0.01, Z1 - SW / 2 - 0.01]) {
    const st = box(diag + 0.55, 0.36, SW, matStringer, 0, 0, 0);
    st.position.set(X_BOTTOM - len / 2, (STEP_TOP(0) + STEP_TOP(STEPS - 1)) / 2 - 0.14, zz);
    st.rotation.z = -ang;
  }
  for (let i = 0; i < STEPS; i++) {
    const top = STEP_TOP(i);
    const xa = X_BOTTOM - (i + 1) * RUN;
    const zA = Z0 + SW, zB = Z1 - SW, zc = (zA + zB) / 2, dz = zB - zA;
    // riser board, set back from the nosing
    const below = i === 0 ? 0 : STEP_TOP(i - 1);
    box(0.028, top - TREAD - below, dz, matRiserB, xa + SETBACK, (below + top - TREAD) / 2, zc);
    // tread board, overhanging the riser on the front and both ends
    walkableMeshes.push(box(RUN + OVER, TREAD, dz + 0.04, matTread, xa + RUN / 2 + OVER / 2, top - TREAD / 2, zc));
    box(0.024, 0.014, dz + 0.04, nosing, xa + RUN + OVER - 0.012, top - TREAD - 0.007, zc);
  }
  // the bottom step needs a footing, and the top a landing deck rather than a solid mass
  // the bottom step is built exactly like the rest: a set-back riser under an
  // overhanging tread, carried on the same stringers
  {
    const zA = Z0 + SW, zB = Z1 - SW, zc = (zA + zB) / 2, dz = zB - zA;
    box(0.028, BASE - TREAD, dz, matRiserB, X_BOTTOM - RUN + SETBACK, (BASE - TREAD) / 2, zc);
    box(RUN + OVER, TREAD, dz + 0.04, matTread, X_BOTTOM - RUN / 2 + OVER / 2, BASE - TREAD / 2, zc);
    box(0.024, 0.014, dz + 0.04, nosing, X_BOTTOM + OVER - 0.012, BASE - TREAD - 0.007, zc);

  }
  const LTOP = STEP_TOP(STEPS - 1);
  walkableMeshes.push(box(2.4, TREAD, Z1 - Z0, matTread, X_BOTTOM - len - 1.2, LTOP - TREAD / 2, (Z0 + Z1) / 2));
  box(2.4, 0.3, SW, matStringer, X_BOTTOM - len - 1.2, LTOP - 0.3 / 2 - TREAD, Z1 - SW / 2 - 0.01);
  box(2.4, 0.3, SW, matStringer, X_BOTTOM - len - 1.2, LTOP - 0.3 / 2 - TREAD, Z0 + SW / 2 + 0.01);
  for (let i = 0; i < 5; i++)                                   // posts holding the landing up
    box(0.12, LTOP - TREAD, 0.12, matStringer, X_BOTTOM - len - 0.15 - i * 0.52, (LTOP - TREAD) / 2, i % 2 ? Z0 + 0.4 : Z1 - 0.4);
  const rail = new THREE.Group(); scene.add(rail);
  const cx = X_BOTTOM - len / 2;

  const top = cyl(0.025, 0.025, Math.hypot(len, STEPS * RISE), matMetal, 0, 0, 0, rail, 12);
  top.position.set(cx, (STEP_TOP(0) + STEP_TOP(STEPS - 1)) / 2 + 1.05, Z1 - 0.02); top.rotation.z = Math.PI / 2 - ang;
  for (let i = 0; i < STEPS; i++) {
    const x = X_BOTTOM - (i + 0.5) * RUN; const y0 = STEP_TOP(i);
    cyl(0.018, 0.018, 1.05, matMetal, x, y0 + 0.52, Z1 - 0.02, rail, 10);
  }
  // Carry the stair rail onto the flat landing so the handrail reads as one safe path.
  const landingRail = cyl(0.025, 0.025, 2.45, matMetal, 0, 0, 0, rail, 12);
  landingRail.position.set(X_BOTTOM - len - 1.2, LTOP + 1.05, Z1 - 0.02); landingRail.rotation.z = Math.PI / 2;
  for (let i = 0; i < 5; i++) cyl(0.018, 0.018, 1.05, matMetal, X_BOTTOM - len - 0.2 - i * 0.52, LTOP + 0.52, Z1 - 0.02, rail, 10);
  for (let i = 0; i < 5; i++) cyl(0.018, 0.018, 1.05, matMetal, X_BOTTOM - len - 0.3 - i * 0.5, STEP_TOP(STEPS) + 0.52, Z1 - 0.02, rail, 10);
})();

/* ---------- verified family chess awards ---------- */
const trophyAwards = [
  { title: '1st Place', event: 'Crowder College Spring Open', date: 'May 30, 2026', venue: 'Not recorded', city: 'Joplin, MO', section: 'Not recorded', finish: '1st place', score: 'Not recorded', rating: '585 → 715 (+130) at this event' },
  { title: 'Outstanding Performance', event: 'Peace Academy K-12 Open', date: 'October 24, 2026', venue: 'Not recorded', city: 'Not recorded', section: 'Section 3 (K-12 U900)', finish: '4th place', score: '4.0 / 5', rating: 'Not recorded', note: 'Awarded for scoring 4.0+ outside the top three.' }
];
const trophyHit = [];
function makeAwardModel(index) {
  const g = new THREE.Group();
  const gold = std({ color: 0xffcc45, metalness: 0.65, roughness: 0.23, emissive: 0xb76b10, emissiveIntensity: 0.25 });
  const black = std({ color: 0x172137, roughness: 0.4 });
  rbox(0.42, 0.10, 0.29, 0.018, black, 0, 0.05, 0, g);
  box(0.30, 0.055, 0.012, gold, 0, 0.061, 0.151, g);
  cyl(0.12, 0.17, 0.035, gold, 0, 0.117, 0, g);
  cyl(0.035, 0.065, 0.17, gold, 0, 0.21, 0, g);
  if (index === 0) {
    const cup = new THREE.Mesh(new THREE.LatheGeometry([[0,0],[0.07,0],[0.13,0.055],[0.17,0.19],[0.15,0.20],[0.12,0.065],[0.05,0.025]].map(p => new THREE.Vector2(...p)), 32), gold);
    cup.position.y = 0.29; g.add(cup);
    for (const side of [-1,1]) {
      const handle = new THREE.Mesh(new THREE.TorusGeometry(0.10, 0.018, 8, 24), gold);
      handle.position.set(side * 0.15, 0.39, 0); handle.scale.set(0.75,1,1); g.add(handle);
    }
    sphere(0.045, gold, 0, 0.54, 0, g);
  } else {
    cyl(0.055, 0.12, 0.13, gold, 0, 0.35, 0, g);
    sphere(0.085, gold, 0, 0.455, 0, g);
    cyl(0.10, 0.07, 0.025, gold, 0, 0.53, 0, g);
    for (let i=0;i<5;i++) sphere(0.022, gold, Math.cos(i*Math.PI*2/5)*0.08, 0.56, Math.sin(i*Math.PI*2/5)*0.08, g);
  }
  return g;
}
for (let i=0;i<2;i++) {
  const x = -11.4 + (10+i+0.5)*0.815, y = 3*0.83+0.035;
  const model = makeAwardModel(i); model.position.set(x,y,-3.63); scene.add(model);
  model.traverse(m => { if(m.isMesh) { m.userData.award = i; trophyHit.push(m); } });
  const label = canvasTex(768,192,(ctx,w,h) => {
    ctx.fillStyle='#172137';ctx.fillRect(0,0,w,h);ctx.strokeStyle='#ffcf45';ctx.lineWidth=8;ctx.strokeRect(4,4,w-8,h-8);
    ctx.textAlign='center';ctx.fillStyle='#ffdf71';ctx.font='bold 43px Arial';ctx.fillText(trophyAwards[i].title.toUpperCase(),w/2,64);
    ctx.fillStyle='#fff';ctx.font='30px Arial';ctx.fillText(i===0?'CROWDER · MAY 2026':'PEACE ACADEMY · OCT 2026',w/2,112);ctx.font='27px Arial';ctx.fillText('SELECT TO EXPLORE',w/2,157);
  });
  const plaque = plane(0.75,0.188,basic({map:label}),x,y-0.048,-3.30); plaque.userData.award=i; trophyHit.push(plaque);
  const light = new THREE.PointLight(0xffe4a0, 1.8, 2.2);light.position.set(x,y+0.65,-2.9);scene.add(light);
}
const trophyStyle = document.createElement('style');
trophyStyle.textContent = `#trophy-dialog{margin:auto;inset:0;background:#101827;color:#fff;border:1px solid #f6c84c;border-radius:20px;padding:22px;width:min(640px,calc(100vw - 28px));max-height:calc(100dvh - 28px);overflow:auto;box-sizing:border-box;box-shadow:0 30px 90px #000a}#trophy-dialog::backdrop{background:#020713c9}#trophy-dialog.zoom-mode{width:min(480px,calc(100vw - 28px))}#trophy-dialog.zoom-mode::backdrop{background:#02071366}#trophy-dialog h2{font-size:1.5rem;color:#ffdb67;margin:16px 0 6px}#trophy-dialog p{margin:8px 0}#trophy-dialog button{font:inherit;color:#fff;background:#253658;border:1px solid #7585a4;border-radius:9px;padding:10px 12px;cursor:pointer;min-height:44px}#trophy-dialog button[aria-pressed=true]{border-color:#ffdb67;background:#4a3c17}#trophy-dialog button:focus-visible,#trophy-preview:focus-visible{outline:3px solid #ffdb67;outline-offset:3px}#trophy-choices{display:flex;gap:8px;flex-wrap:wrap}#trophy-dialog [hidden]{display:none!important}#trophy-photo{display:block;width:100%;height:330px;object-fit:contain;border-radius:12px;background:#172238}#trophy-photo-view{margin:0}#trophy-photo-view figcaption{font-size:.85rem;color:#c4d1e7;margin-top:8px}#trophy-preview{width:100%;height:230px;display:block;touch-action:none;border-radius:12px;background:#172238}#trophy-dialog dl{display:grid;grid-template-columns:100px 1fr;gap:9px;margin-bottom:0}#trophy-dialog dt{color:#b8c7df}#trophy-dialog dd{margin:0;overflow-wrap:anywhere}#trophy-close{float:right}#trophy-help{font-size:.85rem;color:#c4d1e7}@media(max-width:500px){#trophy-preview{height:190px}#trophy-dialog{padding:16px}#trophy-dialog dl{grid-template-columns:80px 1fr;font-size:.9rem}}`;
document.head.append(trophyStyle);
const trophyDialog = document.createElement('dialog'); trophyDialog.id='trophy-dialog';
trophyDialog.setAttribute('aria-labelledby','trophy-title');
trophyDialog.innerHTML = `<button id="trophy-close" type="button" aria-label="Close trophy details">✕</button><p>VIHAAN’S CHESS TROPHIES</p><div id="trophy-choices"><button type="button" data-award="0">1st Place</button><button type="button" data-award="1">Outstanding Performance</button></div><h2 id="trophy-title"></h2><p id="trophy-event"></p><canvas id="trophy-preview" tabindex="0" role="img" aria-label="Interactive 3D trophy. Drag or use arrow keys to rotate." aria-describedby="trophy-help"></canvas><figure id="trophy-photo-view" hidden><img id="trophy-photo" loading="lazy" src="images/outstanding-performance-trophy.jpg" alt="Vihaan’s actual Outstanding Performance trophy, with a chess emblem and Outstanding Performance plaque"><figcaption>Actual Outstanding Performance trophy</figcaption></figure><p id="trophy-help">Drag to turn your trophy · Arrow keys rotate · Home resets</p><dl id="trophy-stats"></dl>`;
document.body.append(trophyDialog);
const trophyCanvas = document.getElementById('trophy-preview');
let trophyPreview = null, trophyReturnFocus = null, trophyScroll = 0, trophyOverflow = '', trophyDrag = null;
function ensureTrophyPreview() {
  if(trophyPreview) return;
  const r = new THREE.WebGLRenderer({canvas:trophyCanvas,antialias:true,alpha:true});
  r.setPixelRatio(Math.min(devicePixelRatio,2));r.outputColorSpace=THREE.SRGBColorSpace;
  const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(35,1,0.01,20);
  cam.position.set(0,0.65,1.65);cam.lookAt(0,0.28,0);
  sc.add(new THREE.HemisphereLight(0xffffff,0x7590bb,3));
  const key=new THREE.DirectionalLight(0xffe4b0,4);key.position.set(2,3,4);sc.add(key);
  const models=trophyAwards.map((_,i)=>{const m=makeAwardModel(i);sc.add(m);return m;});
  trophyPreview={renderer:r,scene:sc,camera:cam,models,index:0};
}
function renderTrophyPreview() {
  if(!trophyDialog.open || !trophyPreview || trophyCanvas.hidden)return;
  const p=trophyPreview,w=Math.max(1,trophyCanvas.clientWidth),h=Math.max(1,trophyCanvas.clientHeight);
  if(trophyCanvas.width!==Math.round(w*p.renderer.getPixelRatio()) || trophyCanvas.height!==Math.round(h*p.renderer.getPixelRatio()))p.renderer.setSize(w,h,false);
  p.camera.aspect=w/h;p.camera.updateProjectionMatrix();p.renderer.render(p.scene,p.camera);
}
function openTrophy(index=0) {
  trophyDialog.classList.toggle('zoom-mode',state.mode==='trophy');
  if(!trophyDialog.open) {
    trophyReturnFocus=document.activeElement;trophyScroll=scrollY;trophyOverflow=document.documentElement.style.overflow;
    resetMovement();trophyDialog.showModal();document.documentElement.style.overflow='hidden';
  }
  trophyDrag = null;
  const showPhoto = index === 1;
  trophyCanvas.hidden = showPhoto;
  document.getElementById('trophy-photo-view').hidden = !showPhoto;
  document.getElementById('trophy-help').hidden = showPhoto;
  if (!showPhoto) {
    ensureTrophyPreview();trophyPreview.index=index;
    trophyPreview.models.forEach((m,i)=>{m.visible=i===index;m.rotation.set(0,0,0);});
  }
  const a=trophyAwards[index];document.getElementById('trophy-title').textContent=a.title;document.getElementById('trophy-event').textContent=a.event;
  const dl=document.getElementById('trophy-stats');dl.replaceChildren();
  for(const [name,value] of Object.entries({Date:a.date,Venue:a.venue,City:a.city,Section:a.section,Finish:a.finish,Score:a.score,Rating:a.rating,...(a.note?{'Award rule':a.note}:{})})) {
    const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=name;dd.textContent=value;dl.append(dt,dd);
  }
  trophyDialog.querySelectorAll('[data-award]').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.award)===index)));
  renderTrophyPreview();document.getElementById('trophy-close').focus();
}
function closeTrophy(){trophyDialog.close();}
trophyDialog.addEventListener('keydown', e => {
  if (e.key !== 'Tab') return;
  const focusable = [...trophyDialog.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')]
    .filter(el => !el.hidden && el.getClientRects().length > 0);
  if (!focusable.length) { e.preventDefault(); trophyDialog.focus(); return; }
  const first = focusable[0], last = focusable[focusable.length - 1];
  if (e.shiftKey && (document.activeElement === first || !focusable.includes(document.activeElement))) {
    e.preventDefault(); last.focus();
  } else if (!e.shiftKey && (document.activeElement === last || !focusable.includes(document.activeElement))) {
    e.preventDefault(); first.focus();
  }
});
trophyDialog.addEventListener('close',()=>{trophyDrag=null;resetMovement();document.documentElement.style.overflow=trophyOverflow;window.scrollTo(0,trophyScroll);if(trophyReturnFocus?.isConnected)trophyReturnFocus.focus({preventScroll:true});if(state.mode==='trophy')setMode('home');});
trophyDialog.addEventListener('click',e=>{if(e.target===trophyDialog){const r=trophyDialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeTrophy();}});
document.getElementById('trophy-close').addEventListener('click',closeTrophy);
trophyDialog.querySelectorAll('[data-award]').forEach(b=>b.addEventListener('click',()=>openTrophy(Number(b.dataset.award))));
trophyCanvas.addEventListener('pointerdown',e=>{trophyDrag={x:e.clientX,y:e.clientY,id:e.pointerId};trophyCanvas.setPointerCapture(e.pointerId);});
trophyCanvas.addEventListener('pointermove',e=>{if(!trophyDrag || trophyDrag.id!==e.pointerId)return;const m=trophyPreview.models[trophyPreview.index];m.rotation.y+=(e.clientX-trophyDrag.x)*0.012;m.rotation.x=Math.max(-0.6,Math.min(0.6,m.rotation.x+(e.clientY-trophyDrag.y)*0.008));trophyDrag.x=e.clientX;trophyDrag.y=e.clientY;});
for(const name of ['pointerup','pointercancel','lostpointercapture'])trophyCanvas.addEventListener(name,()=>{trophyDrag=null;});
trophyCanvas.addEventListener('keydown',e=>{const m=trophyPreview.models[trophyPreview.index];if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home'].includes(e.key)){e.preventDefault();e.stopPropagation();if(e.key==='Home')m.rotation.set(0,0,0);else if(e.key==='ArrowLeft'||e.key==='ArrowRight')m.rotation.y+=e.key==='ArrowLeft'?-0.15:0.15;else m.rotation.x=Math.max(-0.6,Math.min(0.6,m.rotation.x+(e.key==='ArrowUp'?-0.1:0.1)));}});

/* ---------- Vihaan: Articulated 3D Character (Sally UX Lead) ---------- */
const personGroup = new THREE.Group();
let vihaanHeadGroup = null, vihaanLeftLeg = null, vihaanRightLeg = null, vihaanTabletGroup = null;
const vihaanRig = {
  g: personGroup,
  torso: null,
  head: null,
  leftLeg: null,
  rightLeg: null,
  leftArm: null,
  rightArm: null,
  phone: null,
  sitProgress: 1.0, // 1 = sitting, 0 = standing/walking
};

const vihaanState = {
  x: -0.18,
  y: BASE + 0.015,
  z: -1.05,
  yaw: -0.28,
  speed: 2.3,
  isWalking: false,
  isSitting: true,
  seat: 'stairs', // 'stairs' | 'table' | 'none'
  walkT: 0,
  queue: [],
  keys: { left: false, right: false, up: false, down: false },
  stepSoundTimer: 0,
  flight: false, flightAltitude: 0, flightRiseHeld: false, wasFlying: false
};
let twoPlayerMode = false;

// Ground click target reticle
let groundTargetMarker = null;

(function vihaanCharacter() {
  const g = personGroup;
  g.position.set(-0.18, BASE + 0.015, -1.05);
  g.rotation.y = -0.28;
  // Kid scale (Nishant, Dec 29, 2026): at 1.06 he stood adult-tall
  // against the room. 0.80 makes him an 8-year-old - about 1.27 world
  // units head-to-toe. The leg IK, pelvis height and step geometry all
  // read personGroup.scale, and the few world-space constants that did
  // not were converted to match (see updateFeet / footDestination).
  g.scale.setScalar(0.80);
  scene.add(g);

  // Ground click target reticle
  const markerTex = canvasTex(128, 128, (ctx) => {
    ctx.strokeStyle = '#ffd500';
    ctx.lineWidth = 10;
    ctx.beginPath(); ctx.arc(64, 64, 52, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = 'rgba(255, 213, 0, 0.4)';
    ctx.beginPath(); ctx.arc(64, 64, 28, 0, Math.PI * 2); ctx.fill();
  });
  groundTargetMarker = plane(0.52, 0.52, basic({ map: markerTex, transparent: true, opacity: 0 }), 0, 0.02, 0);
  groundTargetMarker.rotation.x = -Math.PI / 2;
  groundTargetMarker.visible = false;
  scene.add(groundTargetMarker);

  // Vihaan's varsity hoodie texture: Royal Blue (#1E50C8) with LEGO Yellow (#FFD500) & Red (#E3000B) stripes + 'V' crest
  const hoodieTex = canvasTex(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#1e50c8'; ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 4) { ctx.fillStyle = 'rgba(255,255,255,0.03)'; ctx.fillRect(0, y, w, 2); }
    ctx.fillStyle = '#ffd500'; ctx.fillRect(0, h * 0.28, w, 18);
    ctx.fillStyle = '#e3000b'; ctx.fillRect(0, h * 0.28 + 22, w, 12);
    ctx.fillStyle = '#ffd500';
    ctx.beginPath(); ctx.arc(w * 0.5, h * 0.56, 56, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = 6; ctx.strokeStyle = '#ffffff'; ctx.stroke();
    ctx.font = '800 72px "Geist", Arial, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#10243f'; ctx.fillText('V', w * 0.5, h * 0.57);
  });

  const skin = std({ color: 0xd99b72, roughness: 0.58 });
  const blushM = std({ color: 0xe07a68, roughness: 0.65 });
  const hoodieM = std({ map: hoodieTex, roughness: 0.72 });
  const blueSleeveM = std({ color: 0x1e50c8, roughness: 0.72 });
  const yellowM = std({ color: 0xffd500, roughness: 0.45 });
  const redM = std({ color: 0xe3000b, roughness: 0.42 });
  const jeans = std({ color: 0x1d3258, roughness: 0.82 });
  const hairM = std({ color: 0x141110, roughness: 0.82 });
  const whiteM = std({ color: 0xf7f7f7, roughness: 0.55 });
  const eyeWhite = basic({ color: 0xffffff });
  const irisM = std({ color: 0x24160e, roughness: 0.2 });
  const smileM = std({ color: 0x7a2822, roughness: 0.5 });

  // Pelvis / shorts
  sphere(0.155, jeans, 0, 0.045, 0, g).scale.set(1, 0.68, 1.12);

  // Kid-proportioned torso in Royal Blue varsity hoodie
  const prof = [[0.115, 0.0], [0.175, 0.05], [0.185, 0.18], [0.19, 0.33], [0.182, 0.43], [0.145, 0.49], [0.068, 0.52]].map(([r, y]) => new THREE.Vector2(r, y));
  const torso = add(new THREE.Mesh(new THREE.LatheGeometry(prof, 28), hoodieM), g);
  torso.position.set(0.02, 0.07, 0); torso.rotation.z = -0.12; torso.scale.set(0.76, 1, 1.04);
  vihaanRig.torso = torso;

  // Cozy hood resting behind neck + yellow inner lining
  const hoodBack = sphere(0.105, blueSleeveM, -0.05, 0.53, 0, g, 20, 14); hoodBack.scale.set(0.85, 0.55, 1.25);
  const hoodTrim = add(new THREE.Mesh(new THREE.TorusGeometry(0.078, 0.016, 10, 24), yellowM), g);
  hoodTrim.position.set(0.05, 0.565, 0); hoodTrim.rotation.x = Math.PI / 2; hoodTrim.rotation.y = 0.2;

  // Shoulders + neck
  sphere(0.068, blueSleeveM, 0.04, 0.53, 0.185, g);
  sphere(0.068, blueSleeveM, 0.04, 0.53, -0.185, g);
  cyl(0.044, 0.048, 0.09, skin, 0.07, 0.59, 0, g);

  // Head group
  const headG = new THREE.Group();
  headG.position.set(0.09, 0.72, 0);
  g.add(headG);
  vihaanHeadGroup = headG;
  vihaanRig.head = headG;

  // Kid head
  const headSphere = sphere(0.128, skin, 0, 0, 0, headG, 32, 24);
  headSphere.scale.set(1.02, 1.04, 0.98);

  // Ears
  sphere(0.027, skin, -0.01, -0.005, 0.124, headG, 12, 10);
  sphere(0.027, skin, -0.01, -0.005, -0.124, headG, 12, 10);

  // Button nose & rosy cheeks
  sphere(0.021, skin, 0.125, -0.01, 0, headG, 14, 12);
  sphere(0.022, blushM, 0.102, -0.028, 0.068, headG, 12, 10).scale.set(0.6, 0.75, 1);
  sphere(0.022, blushM, 0.102, -0.028, -0.068, headG, 12, 10).scale.set(0.6, 0.75, 1);

  // Expressive kid eyes
  for (const s of [-1, 1]) {
    const ew = sphere(0.022, eyeWhite, 0.112, 0.018, s * 0.046, headG, 14, 12);
    ew.scale.set(0.65, 1.05, 1.0);
    sphere(0.013, irisM, 0.122, 0.018, s * 0.045, headG, 12, 10).scale.set(0.55, 1.0, 1.0);
    const glint = sphere(0.0048, eyeWhite, 0.128, 0.024, s * 0.041, headG, 8, 8);
    glint.castShadow = false;
    const brow = rbox(0.008, 0.009, 0.036, 0.003, hairM, 0.116, 0.052, s * 0.046, headG);
    brow.rotation.x = s * 0.12;
  }

  // Cheerful smile
  const smile = add(new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.0065, 8, 20, Math.PI * 0.85), smileM), headG);
  smile.position.set(0.113, -0.032, 0); smile.rotation.y = Math.PI / 2; smile.rotation.x = Math.PI * 0.08;

  // Tousled dark hair under cap
  const hairBack = add(new THREE.Mesh(new THREE.SphereGeometry(0.133, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.62), hairM), headG);
  hairBack.position.set(-0.012, 0.015, 0); hairBack.rotation.z = 0.25;
  for (const bz of [-0.055, -0.02, 0.02, 0.055]) {
    sphere(0.026, hairM, 0.095, 0.072, bz, headG, 10, 8).scale.set(0.8, 0.65, 0.9);
  }

  // Baseball Cap
  const capCrown = add(new THREE.Mesh(new THREE.SphereGeometry(0.136, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.52), redM), headG);
  capCrown.position.set(-0.004, 0.032, 0); capCrown.rotation.z = -0.12;
  sphere(0.016, yellowM, -0.02, 0.168, 0, headG, 10, 8);
  const capStud = cyl(0.024, 0.024, 0.012, yellowM, 0.126, 0.095, 0, headG, 18); capStud.rotation.z = Math.PI / 2 - 0.12;
  const visor = rbox(0.11, 0.012, 0.17, 0.005, blueSleeveM, 0.145, 0.066, 0, headG); visor.rotation.z = -0.18;

  // Articulated Arms
  for (const s of [-1, 1]) {
    const armG = new THREE.Group();
    armG.position.set(0.04, 0.51, s * 0.20);
    g.add(armG);
    if (s === -1) vihaanRig.leftArm = armG; else vihaanRig.rightArm = armG;

    const sh = V3(0, 0, 0), el = V3(0.15, -0.21, s * 0.02), wrist = V3(0.31, -0.17, -s * 0.09), hd = V3(0.35, -0.16, -s * 0.11);
    limb(0.044, sh, el, blueSleeveM, armG);
    sphere(0.044, blueSleeveM, el.x, el.y, el.z, armG, 14, 10);
    limb(0.038, el, wrist, blueSleeveM, armG);
    limb(0.040, wrist.clone().lerp(el, 0.18), wrist, yellowM, armG);
    sphere(0.042, skin, hd.x, hd.y, hd.z, armG, 14, 10);
  }

  // Vihaan's glowing tablet
  const phone = rbox(0.088, 0.165, 0.014, 0.008, std({ color: 0x1e50c8, roughness: 0.3, metalness: 0.3 }), 0.43, 0.38, 0, g);
  phone.rotation.set(0.08, 0, 0.55);
  vihaanTabletGroup = phone;
  vihaanRig.phone = phone;
  plane(0.074, 0.148, basic({ map: phoneTex, toneMapped: false }), 0.0, 0, 0.008, phone).castShadow = false;
  const phoneLight = new THREE.PointLight(0xffd500, 0.65, 1.4, 2); phoneLight.position.set(0.38, 0.46, 0); g.add(phoneLight);

  vihaanRig.feet = [];
  // Articulated Kid Legs with High-Top Sneakers
  for (const s of [-1, 1]) {
    const legG = new THREE.Group();
    legG.position.set(0.04, 0.03, s * 0.105);
    g.add(legG);
    if (s === -1) { vihaanRig.leftLeg = legG; vihaanLeftLeg = legG; }
    else { vihaanRig.rightLeg = legG; vihaanRightLeg = legG; }

    const hip = V3(0, 0, 0), knee = V3(0.30, -0.04, s * 0.015), ank = V3(0.365, -0.345, s * 0.015);
    limb(0.068, hip, knee, jeans, legG);
    sphere(0.066, jeans, knee.x, knee.y, knee.z, legG, 16, 12);
    const shinMid = V3(0.335, -0.185, s * 0.015);
    limb(0.054, knee, shinMid, jeans, legG);
    // Keep the lower leg in denim; the white sock-like piece read as a detached boot.
    limb(0.048, shinMid, ank, jeans, legG);

    const walking = new THREE.Group(); g.add(walking);
    const thigh = cyl(0.059, 0.059, 1, jeans, 0, 0, 0, walking);
    const shin = cyl(0.046, 0.053, 1, jeans, 0, 0, 0, walking);
    const joint = sphere(0.061, jeans, 0, 0, 0, walking);
    vihaanRig.feet.push({ side: s, sitting: legG, walking, thigh, shin, joint, position: null, swing: null });
    // High-top sneaker
    const shoeG = new THREE.Group();
    shoeG.position.set(0.42, -0.375, s * 0.015);
    legG.add(shoeG);
    const shoeUpper = add(new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.13, 6, 16), redM), shoeG);
    shoeUpper.rotation.z = Math.PI / 2;
    const toeCap = sphere(0.051, whiteM, 0.065, -0.005, 0, shoeG, 14, 10);
    toeCap.scale.set(1.1, 0.85, 0.98);
    rbox(0.24, 0.026, 0.11, 0.01, whiteM, 0.01, -0.048, 0, shoeG);
    rbox(0.245, 0.010, 0.112, 0.004, yellowM, 0.01, -0.062, 0, shoeG);
    const foot = vihaanRig.feet[vihaanRig.feet.length - 1];
    foot.shoe = shoeG.clone(); walking.add(foot.shoe);

  }

  // Props permanently displayed on step 0 beside where Vihaan sits:
  // 1) LEGO Bricks Stack
  const legoG = new THREE.Group();
  legoG.position.set(-0.22, BASE + 0.005, -1.45);
  legoG.rotation.y = 0.35;
  scene.add(legoG);
  function addLegoBrick(bw, bh, bd, studsX, studsZ, mat, bx, by, bz) {
    rbox(bw, bh, bd, 0.006, mat, bx, by + bh / 2, bz, legoG);
    const sx0 = bx - (studsX - 1) * 0.032, sz0 = bz - (studsZ - 1) * 0.032;
    for (let ix = 0; ix < studsX; ix++) for (let iz = 0; iz < studsZ; iz++) {
      cyl(0.018, 0.018, 0.016, mat, sx0 + ix * 0.064, by + bh + 0.008, sz0 + iz * 0.064, legoG, 14);
    }
  }
  addLegoBrick(0.25, 0.085, 0.13, 4, 2, redM, 0, 0, 0);
  addLegoBrick(0.13, 0.085, 0.13, 2, 2, yellowM, -0.03, 0.085, 0);
  addLegoBrick(0.13, 0.085, 0.13, 2, 2, blueSleeveM, 0.03, 0.17, 0);

  // 2) Golden Chess Championship Trophy on the other side of step 0
  const trophyG = new THREE.Group();
  trophyG.position.set(-0.23, BASE + 0.005, -0.68);
  scene.add(trophyG);
  const goldM = std({ color: 0xffd500, roughness: 0.22, metalness: 0.85, emissive: 0xffa800, emissiveIntensity: 0.12 });
  rbox(0.11, 0.035, 0.11, 0.006, std({ color: 0x22160c, roughness: 0.6 }), 0, 0.017, 0, trophyG);
  cyl(0.018, 0.028, 0.07, goldM, 0, 0.065, 0, trophyG, 16);
  cyl(0.052, 0.026, 0.10, goldM, 0, 0.14, 0, trophyG, 20);
  sphere(0.022, goldM, 0, 0.205, 0, trophyG, 14, 12);
})();
/* ---------- dog (smooth low-poly) ---------- */
const dogGroup = new THREE.Group();
const dogTail = new THREE.Group();
let dogPetTimer = 0;
const petReachTimer = { vihaan: 0, ahaan: 0 };
(function dog() {
  const g = dogGroup; g.position.set(0.92, 0, -1.18); g.rotation.y = 2.35; g.scale.setScalar(0.98); scene.add(g);
  const tan = std({ color: 0xc39a5e, roughness: 0.85 }), dk = std({ color: 0x2a1d12, roughness: 0.9 }), blk = std({ color: 0x0a0a0a, roughness: 0.5 });
  const body = add(new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.36, 6, 20), tan), g); body.position.set(0, 0.2, 0); body.rotation.z = Math.PI / 2;
  const saddle = add(new THREE.Mesh(new THREE.CapsuleGeometry(0.125, 0.3, 6, 20), dk), g); saddle.position.set(-0.02, 0.265, 0); saddle.rotation.z = Math.PI / 2; saddle.scale.set(1, 1.05, 0.8);
  sphere(0.16, tan, 0.2, 0.2, 0, g); sphere(0.15, tan, -0.22, 0.19, 0, g);
  limb(0.09, V3(0.28, 0.25, 0), V3(0.42, 0.48, 0), tan, g);
  const head = sphere(0.11, tan, 0.46, 0.52, 0, g, 24, 18); head.scale.set(1.1, 1, 0.95);
  const muzzle = add(new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.08, 6, 16), dk), g); muzzle.position.set(0.58, 0.48, 0); muzzle.rotation.z = Math.PI / 2;
  sphere(0.028, blk, 0.645, 0.5, 0, g, 12, 10);
  for (const s of [-1, 1]) {
    const ear = add(new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.12, 10), dk), g); ear.position.set(0.42, 0.65, s * 0.065); ear.rotation.x = -s * 0.3; ear.rotation.z = 0.15;
    sphere(0.015, blk, 0.54, 0.55, s * 0.055, g, 8, 6);
    limb(0.04, V3(0.26, 0.12, s * 0.1), V3(0.55, 0.06, s * 0.12), tan, g); sphere(0.045, tan, 0.57, 0.045, s * 0.12, g, 12, 10);
    sphere(0.09, tan, -0.2, 0.12, s * 0.14, g, 16, 12);
    const paw = add(new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 0.12, 4, 12), tan), g); paw.position.set(0.0, 0.045, s * 0.17); paw.rotation.z = Math.PI / 2;
  }
  dogTail.position.set(-0.34,0.21,0);g.add(dogTail);
  limb(0.03,V3(0,0,0),V3(-0.21,-0.08,0.14),dk,dogTail);
  sphere(0.045,dk,-.21,-.08,.14,dogTail,10,8);
  const harness = add(new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.012, 8, 32), blk), g); harness.position.set(0.12, 0.2, 0); harness.rotation.y = Math.PI / 2;
  limb(0.012, V3(0.12, 0.36, 0), V3(0.3, 0.3, 0), blk, g);
})();
const dogHit=[];dogGroup.traverse(o=>{if(o.isMesh)dogHit.push(o);});
function petDog(player='vihaan'){
  dogPetTimer=1.6;
  petReachTimer[player]=1.6;
  const actor=player==='ahaan'?ahaanState:vihaanState;
  actor.yaw=Math.atan2(-(dogGroup.position.z-actor.z),dogGroup.position.x-actor.x);
  (player==='ahaan'?ahaanGroup:personGroup).rotation.y=actor.yaw;
  const prompt=document.getElementById('world-interaction');
  if(prompt){prompt.textContent='Good dog!';prompt.dataset.player='none';prompt.hidden=false;}
}

/* ---------- photoreal characters: image-to-3D meshes generated with Higgsfield (Tripo/Hunyuan), embedded as GLB ---------- */
const GLBS = { person: '', dog: '' };
const characters = [];
function b64ToBuf(b64) { const bin = atob(b64); const u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i); return u8.buffer; }

/* GLTFLoader loads a GLB's embedded images by wrapping each one in a Blob and handing
   URL.createObjectURL(...) to an <img>. Inside the desktop preview that call is shimmed
   to a blob-request:// pseudo-URL the loader cannot fetch, so every texture failed and
   both characters rendered white. So the images never go near a URL here: the container
   is split by hand, each image is decoded straight from its bytes with createImageBitmap,
   and the texture records are stripped from the JSON before parsing so the loader never
   asks for them. Everything else (geometry, material graph, the scene tree) is still
   GLTFLoader's. */
function glbSplit(buf) {
  const dv = new DataView(buf);
  if (dv.getUint32(0, true) !== 0x46546C67) return null;      // 'glTF'
  const total = dv.getUint32(8, true);
  let off = 12, json = null, bin = null;
  while (off + 8 <= total) {
    const len = dv.getUint32(off, true), type = dv.getUint32(off + 4, true);
    if (type === 0x4E4F534A) json = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, off + 8, len)));
    else if (type === 0x004E4942) bin = { offset: off + 8, length: len };
    off += 8 + len;                                            // chunk lengths include their own padding
  }
  return json ? { json, bin } : null;
}
function glbJoin(json, buf, bin) {
  const jsonBytes = new TextEncoder().encode(JSON.stringify(json));
  const jPad = (4 - (jsonBytes.length % 4)) % 4;
  const jLen = jsonBytes.length + jPad;
  const bLen = bin ? bin.length + ((4 - (bin.length % 4)) % 4) : 0;
  const total = 12 + 8 + jLen + (bin ? 8 + bLen : 0);
  const out = new ArrayBuffer(total), dv = new DataView(out), u8 = new Uint8Array(out);
  dv.setUint32(0, 0x46546C67, true); dv.setUint32(4, 2, true); dv.setUint32(8, total, true);
  dv.setUint32(12, jLen, true); dv.setUint32(16, 0x4E4F534A, true);
  u8.set(jsonBytes, 20); u8.fill(0x20, 20 + jsonBytes.length, 20 + jLen);   // JSON pads with spaces
  if (bin) {
    const at = 20 + jLen;
    dv.setUint32(at, bLen, true); dv.setUint32(at + 4, 0x004E4942, true);
    u8.set(new Uint8Array(buf, bin.offset, bin.length), at + 8);
  }
  return out;
}
/* the source image index, whether it is declared plainly or through EXT_texture_webp */
function texSource(json, index) {
  const t = json.textures && json.textures[index];
  if (!t) return undefined;
  if (t.source !== undefined) return t.source;
  const ext = t.extensions || {};
  for (const k of ['EXT_texture_webp', 'EXT_texture_avif', 'KHR_texture_basisu']) if (ext[k]) return ext[k].source;
  return undefined;
}
const WRAP = { 33071: THREE.ClampToEdgeWrapping, 33648: THREE.MirroredRepeatWrapping, 10497: THREE.RepeatWrapping };
async function decodeGlbImages(json, buf, bin) {
  const images = json.images || [];
  return Promise.all(images.map(async (im) => {
    if (im.bufferView === undefined || !bin) return null;
    const bv = json.bufferViews[im.bufferView];
    const bytes = new Uint8Array(buf, bin.offset + (bv.byteOffset || 0), bv.byteLength);
    const blob = new Blob([bytes], { type: im.mimeType || 'image/png' });
    try {
      if (typeof createImageBitmap === 'function') return await createImageBitmap(blob);   // no URL involved
    } catch (e) { /* fall through to the data-URL path */ }
    let s = ''; for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    const url = `data:${im.mimeType || 'image/png'};base64,${btoa(s)}`;
    return await new Promise((res, rej) => { const img = new __threeuiStorageImage(); img.onload = () => res(img); img.onerror = rej; img.src = url; });
  }));
}
function makeTexture(json, bitmaps, texIndex, srgb) {
  const src = texSource(json, texIndex);
  const img = src === undefined ? null : bitmaps[src];
  if (!img) return null;
  const tex = new THREE.Texture(img);
  const sampler = (json.samplers || [])[(json.textures[texIndex] || {}).sampler] || {};
  tex.wrapS = WRAP[sampler.wrapS] || THREE.RepeatWrapping;
  tex.wrapT = WRAP[sampler.wrapT] || THREE.RepeatWrapping;
  tex.flipY = false;                                   // glTF images are already top-left
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 8;
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

async function loadCharacter(b64, opts) {
  if (!b64 || b64.length < 100) return;
  try {
    const buf = b64ToBuf(b64);
    const split = glbSplit(buf);
    if (!split) { console.warn('character: not a GLB'); return; }
    const { json, bin } = split;
    const original = JSON.parse(JSON.stringify(json));    // keep the texture graph for later
    const bitmaps = await decodeGlbImages(json, buf, bin);

    // strip every image and texture record so GLTFLoader never reaches for a URL
    const stripped = json;
    delete stripped.images; delete stripped.textures; delete stripped.samplers;
    if (stripped.extensionsUsed) stripped.extensionsUsed = stripped.extensionsUsed.filter((e) => !/texture/i.test(e));
    if (stripped.extensionsRequired) stripped.extensionsRequired = stripped.extensionsRequired.filter((e) => !/texture/i.test(e));
    for (const m of stripped.materials || []) {
      const pbr = m.pbrMetallicRoughness;
      if (pbr) { delete pbr.baseColorTexture; delete pbr.metallicRoughnessTexture; }
      delete m.normalTexture; delete m.occlusionTexture; delete m.emissiveTexture;
      if (m.extensions) delete m.extensions.KHR_materials_pbrSpecularGlossiness;
    }

    const { GLTFLoader } = await import('https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/loaders/GLTFLoader.js');
    const loader = new GLTFLoader();
    loader.parse(glbJoin(stripped, buf, bin), '', (gltf) => {
      const root = gltf.scene;
      const assoc = gltf.parser && gltf.parser.associations;
      root.traverse((o) => {
        if (!o.isMesh) return;
        o.castShadow = true; o.receiveShadow = true;
        const mat = o.material; if (!mat) return;
        const mi = (assoc && assoc.get(mat) && assoc.get(mat).materials) ?? 0;
        const src = (original.materials || [])[mi];
        if (src) {
          const pbr = src.pbrMetallicRoughness || {};
          if (pbr.baseColorTexture) mat.map = makeTexture(original, bitmaps, pbr.baseColorTexture.index, true);
          if (pbr.metallicRoughnessTexture) {
            const t = makeTexture(original, bitmaps, pbr.metallicRoughnessTexture.index, false);
            mat.roughnessMap = t; mat.metalnessMap = t;      // G = roughness, B = metalness
          }
          if (src.normalTexture) {
            mat.normalMap = makeTexture(original, bitmaps, src.normalTexture.index, false);
            if (src.normalTexture.scale !== undefined) mat.normalScale.setScalar(src.normalTexture.scale);
          }
        }
        mat.side = THREE.FrontSide;
        mat.roughness = mat.roughnessMap ? 1 : Math.max(0.55, mat.roughness ?? 0.8);
        mat.metalness = 0;
        mat.needsUpdate = true;
      });
      const box = new THREE.Box3().setFromObject(root); const size = box.getSize(new THREE.Vector3()); const ctr = box.getCenter(new THREE.Vector3());
      const dim = opts.axis === 'max' ? Math.max(size.x, size.y, size.z) : size.y; const sc = opts.size / dim;
      const g = new THREE.Group(); g.add(root);
      root.position.set(-ctr.x * sc, -box.min.y * sc, -ctr.z * sc); root.scale.setScalar(sc);
      g.position.set(opts.x, opts.y, opts.z); g.rotation.y = opts.yaw; scene.add(g); characters.push(g);
      if (opts.hide) opts.hide.visible = false;
      if (window.markShadows) window.markShadows();
    }, (err) => console.warn('character parse failed', err));
  } catch (e) { console.warn('character load failed', e); }
}
// Tripo (orientation: align_image) puts the subject's front on its local -z. rotation.y = -PI/2 faces +x (down the flight, to the right).
// Person: sits on the front edge of step 1 (tread top 0.53) facing right, feet on the floor just past the bottom step.
// Vihaan is already on the stairs in personGroup; register him in characters[]
characters.push(personGroup);
// Ahaan reuses the room's kid-proportioned procedural avatar, with a separate
// green hoodie and rig state so he can walk independently in Play together.
const ahaanGroup = personGroup.clone(true);
const avatarNodes = [], ahaanNodes = [];
personGroup.traverse(node => avatarNodes.push(node));
ahaanGroup.traverse(node => ahaanNodes.push(node));
const ahaanNodeMap = new Map(avatarNodes.map((node, i) => [node, ahaanNodes[i]]));
const ahaanRig = {
  torso: ahaanNodeMap.get(vihaanRig.torso),
  head: ahaanNodeMap.get(vihaanRig.head),
  leftArm: ahaanNodeMap.get(vihaanRig.leftArm),
  rightArm: ahaanNodeMap.get(vihaanRig.rightArm),
  phone: ahaanNodeMap.get(vihaanRig.phone),
  feet: vihaanRig.feet.map(foot => ({ side: foot.side, sitting: ahaanNodeMap.get(foot.sitting), walking: ahaanNodeMap.get(foot.walking), thigh: ahaanNodeMap.get(foot.thigh), shin: ahaanNodeMap.get(foot.shin), joint: ahaanNodeMap.get(foot.joint), shoe: ahaanNodeMap.get(foot.shoe) }))
};
ahaanGroup.traverse(node => {
  if (!node.isMesh || !node.material) return;
  const recolor = material => {
    const copy = material.clone();
    if (copy.color?.getHex() === 0x1e50c8) copy.color.set(0x218a72);
    return copy;
  };
  node.material = Array.isArray(node.material) ? node.material.map(recolor) : recolor(node.material);
});
if (ahaanRig.torso?.material) {
  ahaanRig.torso.material.map = null;
  ahaanRig.torso.material.color.set(0x218a72);
  ahaanRig.torso.material.needsUpdate = true;
}
if (ahaanRig.phone) ahaanRig.phone.visible = false;
ahaanGroup.visible = false;
scene.add(ahaanGroup);
function makePlayerLabel(text, color) {
  const map = canvasTex(256, 64, ctx => {
    ctx.fillStyle = 'rgba(12,19,31,.9)'; ctx.beginPath(); ctx.roundRect(8, 8, 240, 48, 22); ctx.fill();
    ctx.strokeStyle = color; ctx.lineWidth = 4; ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = '800 28px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, 128, 33);
  });
  const label = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthTest: false, depthWrite: false }));
  label.position.set(0, 1.62, 0); label.scale.set(1.25, 0.32, 1); label.renderOrder=10; label.visible = false;
  return label;
}
const vihaanNameLabel = makePlayerLabel('VIHAAN', '#ffd500');
const ahaanNameLabel = makePlayerLabel('AHAAN', '#68e0b0');
personGroup.add(vihaanNameLabel); ahaanGroup.add(ahaanNameLabel);
const ahaanState = { x: 0.5, y: BASE + 0.015, z: -1.05, yaw: -0.28, velocity: 0, walkT: 0, flight: false, flightAltitude: 0, flightRiseHeld: false, wasFlying: false, keys: { left: false, right: false, up: false, down: false } };
// Load Vihaan's playful puppy dog mesh from local images/dog.bin (with fallback to dogGroup)
(async () => {
  try {
    const res = await fetch('images/dog.bin');
    if (!res.ok) return;
    const bytes = new Uint8Array(await res.arrayBuffer());
    let text = '';
    for (let offset = 0; offset < bytes.length; offset += 32768) {
      text += String.fromCharCode(...bytes.subarray(offset, offset + 32768));
    }
    loadCharacter(btoa(text), { size: 1.05, axis: 'max', x: 1.05, y: 0.0, z: -1.25, yaw: -1.56, hide: dogGroup });
  } catch (e) { console.warn('dog.bin fallback to dogGroup', e); }
})();

/* ---------- arcade cabinet: extruded side profile, side art, backlit marquee ---------- */
const arcadeGroup = new THREE.Group();
const arcadeHit = [];
const arcadeControls = [];
const ARC = { screenPos: V3(), screenNormal: V3() };
(function arcade() {
  const g = arcadeGroup; g.position.set(-0.3, 0, -2.95); g.rotation.y = 0.12; scene.add(g);
  const W = 0.76;
  // side profile: x = depth (front is +x → world +z after rotation), y = height
  const P = [[-0.38, 0], [0.36, 0], [0.36, 0.84], [0.53, 0.96], [0.53, 1.06], [0.31, 1.15], [0.31, 1.21], [0.21, 1.73], [0.36, 1.77], [0.36, 2.02], [0.12, 2.06], [-0.38, 2.06]];
  const shape = new THREE.Shape(P.map(([x, y]) => new THREE.Vector2(x, y)));
  const geo = new THREE.ExtrudeGeometry(shape, { depth: W, bevelEnabled: false, steps: 1 });
  const matSideArt = std({ map: sideArtTex, roughness: 0.5 });
  const matLaminate = std({ map: laminateTex, roughness: 0.55 });
  const body = new THREE.Mesh(geo, [matSideArt, matLaminate]); body.rotation.y = -Math.PI / 2; body.position.x = W / 2; add(body, g); arcadeHit.push(body);
  // helper: plane on a profile face (from point i to i+1), inset by `off` along the outward normal
  const face = (i, off) => { const [x0, y0] = P[i], [x1, y1] = P[i + 1]; const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy); const n = V3(0, -dx / L, dy / L); /* outward normal in group coords (y, z) */ const c = V3(0, (y0 + y1) / 2, (x0 + x1) / 2).addScaledVector(n, off); return { c, n, L, rx: -Math.atan2(n.y, n.z) }; };
  // screen face (P[6] -> P[7])
  const sf = face(6, 0);
  ARC.screenPos.copy(sf.c); ARC.screenNormal.copy(sf.n);
  const bez = plane(0.72, sf.L + 0.02, std({ map: bezelTex, roughness: 0.6 }), 0, 0, 0, g); bez.position.copy(sf.c).addScaledVector(sf.n, 0.004); bez.rotation.x = sf.rx; bez.castShadow = false;
  const scr = plane(0.56, 0.42, basic({ map: arcadeTex, toneMapped: false }), 0, 0, 0, g); scr.position.copy(sf.c).addScaledVector(sf.n, 0.009); scr.rotation.x = sf.rx; scr.castShadow = false;
  const glass = plane(0.72, sf.L + 0.02, new THREE.MeshPhysicalMaterial({ color: 0x000000, roughness: 0.08, metalness: 0, transparent: true, opacity: 0.12, clearcoat: 1, clearcoatRoughness: 0.1 }), 0, 0, 0, g); glass.position.copy(sf.c).addScaledVector(sf.n, 0.013); glass.rotation.x = sf.rx; glass.castShadow = false;
  const screenLight = new THREE.PointLight(0xff5a1a, 1.4, 2.2, 2); screenLight.position.copy(sf.c).addScaledVector(sf.n, 0.3); g.add(screenLight);
  // marquee (P[8] -> P[9]) vertical face, backlit
  const mf = face(8, 0);
  const mq = plane(0.68, mf.L - 0.02, basic({ map: marqueeTex, toneMapped: false }), 0, 0, 0, g); mq.position.copy(mf.c).addScaledVector(mf.n, 0.004); mq.rotation.x = mf.rx; mq.castShadow = false;
  const mqGlass = plane(0.7, mf.L, new THREE.MeshPhysicalMaterial({ color: 0x000000, roughness: 0.05, transparent: true, opacity: 0.1, clearcoat: 1 }), 0, 0, 0, g); mqGlass.position.copy(mf.c).addScaledVector(mf.n, 0.009); mqGlass.rotation.x = mf.rx; mqGlass.castShadow = false;
  const marqueeLight = new THREE.PointLight(0xff5a20, 2.0, 2.4, 2); marqueeLight.position.copy(mf.c).addScaledVector(mf.n, 0.25); g.add(marqueeLight);
  // speaker grille on the small ledge under the marquee (P[7] -> P[8])
  const gf = face(7, 0.003);
  const grille = plane(0.5, gf.L - 0.01, std({ color: 0x060606, roughness: 0.9 }), 0, 0, 0, g); grille.position.copy(gf.c); grille.rotation.x = gf.rx;
  // control panel top (P[4] -> P[5]) with overlay art, joystick and 6 buttons
  const cf = face(4, 0.003);
  const ov = plane(0.72, cf.L - 0.01, std({ map: panelTex, roughness: 0.5 }), 0, 0, 0, g); ov.position.copy(cf.c); ov.rotation.x = cf.rx; ov.castShadow = false;
  const onPanel = (u, v, out) => out.copy(cf.c).addScaledVector(V3(1, 0, 0), u).addScaledVector(V3(0, cf.n.z, -cf.n.y).normalize(), v); // u across width, v along the face (toward the back is +)
  const alongUp = V3(0, cf.n.z, -cf.n.y).normalize().negate(); // toward the player
  const qN = new THREE.Quaternion().setFromUnitVectors(UP, cf.n.clone());
  const btnBase = std({ color: 0x0a0a0a, roughness: 0.4, metalness: 0.3 });
  const btnCols = [0xff2a2a, 0x2a6cff, 0xffffff, 0xff2a2a, 0x2a6cff, 0xffffff];
  btnCols.forEach((c, i) => {
    const col = i % 3, row = Math.floor(i / 3); const pos = onPanel(0.02 + col * 0.085 + row * 0.02, 0.055 - row * 0.075, V3());
    const ring = cyl(0.03, 0.03, 0.012, btnBase, 0, 0, 0, g, 24); ring.position.copy(pos).addScaledVector(cf.n, 0.004); ring.quaternion.copy(qN);
    const cap = cyl(0.023, 0.025, 0.014, std({ color: c, emissive: c, emissiveIntensity: 0.35, roughness: 0.35 }), 0, 0, 0, g, 24); cap.position.copy(pos).addScaledVector(cf.n, 0.014); cap.quaternion.copy(qN);cap.userData.arcadeAction='button';arcadeControls.push(cap);
    const dome = sphere(0.023, std({ color: c, emissive: c, emissiveIntensity: 0.35, roughness: 0.35 }), 0, 0, 0, g, 20, 14); dome.position.copy(pos).addScaledVector(cf.n, 0.02); dome.scale.set(1, 0.45, 1); dome.quaternion.copy(qN);dome.userData.arcadeAction='button';arcadeControls.push(dome);
  });
  const jp = onPanel(-0.24, 0.0, V3());
  const jb = cyl(0.045, 0.05, 0.01, btnBase, 0, 0, 0, g, 24); jb.position.copy(jp).addScaledVector(cf.n, 0.004); jb.quaternion.copy(qN);
  const jd = sphere(0.032, std({ color: 0x0a0a0a, roughness: 0.7 }), 0, 0, 0, g, 20, 14); jd.position.copy(jp).addScaledVector(cf.n, 0.012); jd.scale.set(1, 0.6, 1); jd.quaternion.copy(qN);
  const js = cyl(0.008, 0.009, 0.11, matSteel, 0, 0, 0, g, 12); js.position.copy(jp).addScaledVector(cf.n, 0.065).addScaledVector(alongUp, 0.02); js.quaternion.copy(qN); js.rotateX(0.25);js.userData.arcadeAction='joystick';arcadeControls.push(js);
  const jball = sphere(0.03, std({ color: 0xff2a2a, roughness: 0.25 }), 0, 0, 0, g, 24, 18); jball.position.copy(jp).addScaledVector(cf.n, 0.125).addScaledVector(alongUp, 0.035); jball.userData.arcadeAction='joystick'; arcadeControls.push(jball);
  for(const obj of g.children) if(obj.isMesh&&obj.material?.color&&[0xff2a2a,0x2a6cff,0xffffff].includes(obj.material.color.getHex())){obj.userData.arcadeAction='button';arcadeControls.push(obj);}
  // coin door on the lower front (P[1] -> P[2]), kick plate with vents
  const ff = face(1, 0.0);
  const coin = rbox(0.28, 0.24, 0.02, 0.008, std({ map: coinTex, roughness: 0.45, metalness: 0.4 }), 0, 0, 0, g); coin.position.copy(ff.c).addScaledVector(ff.n, 0.008).add(V3(0, 0.02, 0)); coin.rotation.x = ff.rx;
  for (const sx of [-0.05, 0.05]) { const slot = cyl(0.012, 0.012, 0.03, matSteel, 0, 0, 0, g, 16); slot.position.copy(coin.position).add(V3(sx, 0.045, 0.012)); slot.rotation.x = Math.PI / 2; }
  const ret = rbox(0.09, 0.045, 0.012, 0.005, std({ color: 0x050505 }), 0, 0, 0, g); ret.position.copy(coin.position).add(V3(0, -0.075, 0.012));
  const kick = rbox(0.72, 0.13, 0.016, 0.006, std({ color: 0x0c0c0c, roughness: 0.6, metalness: 0.4 }), 0, 0, 0, g); kick.position.copy(ff.c).addScaledVector(ff.n, 0.006).setY(0.075);
  for (let i = 0; i < 5; i++) box(0.5, 0.008, 0.02, std({ color: 0x000000 }), 0, 0.045 + i * 0.016, ff.c.z + 0.02, g);
  // orange T-molding along the side edges (front + top) and across the front lip
  const trim = std({ color: 0xff4d00, emissive: 0xff4d00, emissiveIntensity: 0.55, roughness: 0.5 });
  for (const sgn of [-1, 1]) for (let i = 1; i < P.length - 1; i++) { const [x0, y0] = P[i], [x1, y1] = P[i + 1]; limb(0.0085, V3(sgn * W / 2, y0, x0), V3(sgn * W / 2, y1, x1), trim, g, 3, 10); }
  const lip = cyl(0.0085, 0.0085, W, trim, 0, 0, 0, g, 10); lip.position.set(0, P[3][1], P[3][0]); lip.rotation.z = Math.PI / 2;
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex, color: 0xff4d00, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false })); glow.position.set(0, 1.4, 0.4); glow.scale.set(1.5, 1.4, 1); g.add(glow);
})();

const doorHit = [];
const chessHit = [];
const slider = { front: null, shut: 0, open: 0, t: 0, want: 0 };
let teaRoomGroup = null;
/* ---------- sliding door, standing open onto the play room ---------- */
(function door() {
  const g = new THREE.Group(); g.position.set(1.35, 0, -3.5); scene.add(g);
  const fw = 1.98, fh = 2.62, DEPTH = 3.1;

  /* the room beyond: the opening has to look into somewhere, or a sliding door
     is just a lighter shade of the black wall it replaced */
  const room = new THREE.Group(); g.add(room);
  const rw = 1.55;
  const tat = plane(rw * 2, DEPTH, matTatami, 0, 0.02, -DEPTH / 2 - 0.15, room);
  tat.rotation.x = -Math.PI / 2; tat.receiveShadow = true;
  plane(rw * 2, 2.7, matPlaster, 0, 1.35, -DEPTH - 0.15, room);                       // back
  const wl = plane(DEPTH, 2.7, matPlaster, -rw, 1.35, -DEPTH / 2 - 0.15, room); wl.rotation.y = Math.PI / 2;
  const wr = plane(DEPTH, 2.7, matPlaster, rw, 1.35, -DEPTH / 2 - 0.15, room); wr.rotation.y = -Math.PI / 2;
  const cl = plane(rw * 2, DEPTH, matCeil, 0, 2.7, -DEPTH / 2 - 0.15, room); cl.rotation.x = Math.PI / 2;
  // low table, two cushions and a floor lamp: somebody plays in here
  box(0.86, 0.055, 0.56, matTimber, 0.05, 0.3, -1.5, room);
  for (const [cx, cz] of [[-0.28, -1.5], [0.42, -1.5]]) cyl(0.05, 0.05, 0.26, matTimber, cx, 0.16, cz, room, 8);
  const zab = std({ color: 0x2f4a6b, roughness: 0.95 });
  rbox(0.5, 0.09, 0.5, 0.03, zab, -0.62, 0.07, -1.35, room);
  rbox(0.5, 0.09, 0.5, 0.03, zab, 0.72, 0.07, -1.72, room);
  teaRoomGroup = room;
  // a chochin lantern, the warm source that makes the doorway glow
  const lant = cyl(0.16, 0.16, 0.36, std({ color: 0xfff0d2, emissive: 0xffd9a0, emissiveIntensity: 2.4, roughness: 1 }), 0.1, 1.62, -1.5, room, 18);
  lant.castShadow = false;
  const lampL = new THREE.PointLight(0xffd6a0, 11, 6.5, 2); lampL.position.set(0.1, 1.5, -1.5); room.add(lampL);
  const glowL = new THREE.PointLight(0xffe4bc, 6, 5, 2); glowL.position.set(0.2, 1.4, -1.1); room.add(glowL);
  // a hanging scroll on the end wall
  const kake = canvasTex(256, 640, (c, w, h) => {
    c.fillStyle = '#e7dcc6'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#3d3226'; c.fillRect(0, 0, w, 46); c.fillRect(0, h - 46, w, 46);
    c.fillStyle = '#20242c'; c.font = '600 130px "Geist", serif'; c.textAlign = 'center';
    c.fillText('遊', w / 2, h * 0.46); c.fillText('場', w / 2, h * 0.72);
  });
  plane(0.42, 1.05, std({ map: kake, roughness: 0.95 }), -0.72, 1.5, -DEPTH - 0.13, room).castShadow = false;

  /* frame: post, head and a double track */
  box(0.13, fh + 0.34, 0.16, matTimber, -fw / 2 - 0.06, (fh + 0.34) / 2, 0, g);
  box(0.13, fh + 0.34, 0.16, matTimber, fw / 2 + 0.06, (fh + 0.34) / 2, 0, g);
  box(fw + 0.38, 0.15, 0.17, matTimber, 0, fh + 0.075, 0, g);                          // kamoi
  box(fw + 0.38, 0.07, 0.17, matTimber, 0, 0.052, 0, g);                               // shikii
  box(fw + 0.38, 0.5, 0.14, matTimber, 0, fh + 0.4, 0, g);                             // ranma panel above
  box(fw + 0.3, 7.6 - fh - 0.9, 0.14, matWall, 0, fh + 0.65 + (7.6 - fh - 0.9) / 2, 0, g);

  /* two panels on the track: the left one shut, the right slid behind it, so the
     opening sits on the camera side and the room reads through it */
  const panel = (cx, z) => {
    const pg = new THREE.Group(); pg.position.set(cx, 0, z); g.add(pg);
    const pw = fw / 2 - 0.01, ph = fh - 0.12;
    const sh = plane(pw - 0.05, ph - 0.05, matShoji, 0, ph / 2 + 0.07, 0, pg); sh.castShadow = false;
    box(0.035, ph, 0.045, matTimber, -pw / 2 + 0.017, ph / 2 + 0.07, 0.01, pg);
    box(0.035, ph, 0.045, matTimber, pw / 2 - 0.017, ph / 2 + 0.07, 0.01, pg);
    box(pw, 0.05, 0.045, matTimber, 0, ph + 0.045, 0.01, pg);
    box(pw, 0.07, 0.045, matTimber, 0, 0.105, 0.01, pg);
    box(pw, 0.035, 0.045, matTimber, 0, ph * 0.55, 0.01, pg);                          // mid rail
    cyl(0.035, 0.035, 0.012, matDark, pw / 2 - 0.12, ph * 0.42, 0.03, pg, 12).rotation.x = Math.PI / 2;  // hikite
    return pg;
  };
  // a single leaf on its track, parked to the left so the room shows through
  const front = panel(-fw / 4, 0.02);
  // hovering the doorway runs it the rest of the way open
  slider.front = front; slider.shut = -fw / 4; slider.open = -fw / 4 - (fw / 2 - 0.06);
  front.traverse(o => { if (o.isMesh) doorHit.push(o); });
  doorHit.push(plane(fw, fh, basic({ visible: false }), 0, fh / 2, 0.12, g));   // a catcher over the whole opening
  plane(1.0, 1.4, basic({ map: signTex, transparent: true }), fw / 2 + 0.72, 1.6, 0.02, g).castShadow = false;
})();

/* ========================================================================
   TEA ROOM 3D CHESS TABLE & ROBO-PAWN (SALLY UX LEAD)
   ======================================================================== */
const piece3DMeshes = Array(8).fill(null).map(() => Array(8).fill(null));
const active3DAnimations = [];
let roboFaceCtx = null, roboFaceTex = null, roboPawnGroup = null, roboAntennaLight = null;
let currentRoboMood = 'happy';

function drawRoboFace(mood) {
  currentRoboMood = mood;
  if (!roboFaceCtx) return;
  const ctx = roboFaceCtx;
  ctx.fillStyle = '#091522';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#2dc5a1';
  ctx.fillStyle = '#2dc5a1';
  ctx.shadowColor = '#2dc5a1';
  ctx.shadowBlur = 14;
  ctx.lineWidth = 14;
  ctx.lineCap = 'round';

  if (mood === 'thinking') {
    for (const cx of [80, 176]) {
      ctx.beginPath();
      ctx.arc(cx, 128, 28, 0, Math.PI * 1.55);
      ctx.stroke();
    }
  } else if (mood === 'check') {
    ctx.beginPath(); ctx.arc(80, 128, 28, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(176, 128, 28, 0, Math.PI * 2); ctx.stroke();
  } else if (mood === 'win' || mood === 'celebrate') {
    ctx.font = '84px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('★', 80, 128); ctx.fillText('★', 176, 128);
  } else {
    // Happy chevron eyes: ^  ^
    ctx.beginPath();
    ctx.moveTo(56, 142); ctx.lineTo(80, 110); ctx.lineTo(104, 142);
    ctx.moveTo(152, 142); ctx.lineTo(176, 110); ctx.lineTo(200, 142);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(128, 178, 24, 0.2, Math.PI - 0.2);
  ctx.stroke();

  if (roboFaceTex) roboFaceTex.needsUpdate = true;
}

function create3DPiece(type, color, matWhite, matBlack) {
  const g = new THREE.Group();
  const isW = color === 'w';
  const mat = isW ? matWhite : matBlack;
  const matGoldTrim = std({ color: 0xffd500, metalness: 0.85, roughness: 0.25, emissive: 0xffa800, emissiveIntensity: 0.1 });

  cyl(0.016, 0.019, 0.006, mat, 0, 0.003, 0, g, 14);
  cyl(0.014, 0.016, 0.003, matGoldTrim, 0, 0.0075, 0, g, 14);

  if (type === 'P') {
    cyl(0.008, 0.013, 0.018, mat, 0, 0.018, 0, g, 12);
    cyl(0.012, 0.012, 0.003, matGoldTrim, 0, 0.027, 0, g, 12);
    sphere(0.010, mat, 0, 0.035, 0, g, 12, 10);
  } else if (type === 'R') {
    cyl(0.011, 0.014, 0.026, mat, 0, 0.021, 0, g, 12);
    cyl(0.015, 0.013, 0.007, mat, 0, 0.036, 0, g, 14);
    sphere(0.006, matGoldTrim, 0, 0.040, 0, g, 8, 8);
  } else if (type === 'N') {
    cyl(0.010, 0.014, 0.018, mat, 0, 0.017, 0, g, 12);
    const head = rbox(0.018, 0.024, 0.014, 0.003, mat, 0.004, 0.032, 0, g);
    head.rotation.z = isW ? -0.2 : 0.2;
    rbox(0.012, 0.010, 0.010, 0.002, mat, isW ? 0.014 : -0.014, 0.034, 0, g);
  } else if (type === 'B') {
    cyl(0.009, 0.014, 0.024, mat, 0, 0.020, 0, g, 12);
    cyl(0.012, 0.012, 0.003, matGoldTrim, 0, 0.032, 0, g, 12);
    sphere(0.009, mat, 0, 0.040, 0, g, 12, 10).scale.set(0.85, 1.3, 0.85);
    sphere(0.004, matGoldTrim, 0, 0.052, 0, g, 8, 8);
  } else if (type === 'Q') {
    cyl(0.010, 0.014, 0.032, mat, 0, 0.024, 0, g, 14);
    cyl(0.014, 0.010, 0.006, matGoldTrim, 0, 0.042, 0, g, 14);
    sphere(0.008, mat, 0, 0.048, 0, g, 12, 10);
    sphere(0.004, matGoldTrim, 0, 0.056, 0, g, 8, 8);
  } else if (type === 'K') {
    cyl(0.011, 0.015, 0.036, mat, 0, 0.026, 0, g, 14);
    cyl(0.015, 0.011, 0.007, matGoldTrim, 0, 0.046, 0, g, 14);
    sphere(0.009, mat, 0, 0.053, 0, g, 12, 10);
    box(0.003, 0.012, 0.003, matGoldTrim, 0, 0.064, 0, g);
    box(0.009, 0.003, 0.003, matGoldTrim, 0, 0.065, 0, g);
  }
  g.rotation.y = isW ? 0 : Math.PI;
  return g;
}

function setupTeaRoomChess(room) {
  const chessBoardG = new THREE.Group();
  chessBoardG.position.set(0.05, 0.328, -1.5);
  room.add(chessBoardG);

  const matWalnut = std({ color: 0x2e1a10, roughness: 0.45 });
  const matGoldTrim = std({ color: 0xffd500, metalness: 0.75, roughness: 0.28 });
  rbox(0.48, 0.024, 0.48, 0.008, matWalnut, 0, 0.012, 0, chessBoardG);
  box(0.42, 0.003, 0.42, matGoldTrim, 0, 0.0245, 0, chessBoardG);

  const matLightSq = std({ color: 0xe5ceab, roughness: 0.38 });
  const matDarkSq = std({ color: 0x4a2e1d, roughness: 0.38 });
  const SQ_SZ = 0.048;

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const sqX = (3.5 - r) * SQ_SZ;
      const sqZ = (c - 3.5) * SQ_SZ;
      const isDark = (r + c) % 2 === 1;
      const sqMesh = box(SQ_SZ - 0.002, 0.004, SQ_SZ - 0.002, isDark ? matDarkSq : matLightSq, sqX, 0.026, sqZ, chessBoardG);
      sqMesh.userData = { isChessSquare: true, r, c };
      chessHit.push(sqMesh);
    }
  }

  const boardCatcher = box(0.48, 0.08, 0.48, basic({ visible: false }), 0, 0.04, 0, chessBoardG);
  boardCatcher.userData = { isChessBoard: true };
  chessHit.push(boardCatcher);

  const matWhitePiece = std({ color: 0xf6f1e8, roughness: 0.25, metalness: 0.15 });
  const matBlackPiece = std({ color: 0x181720, roughness: 0.28, metalness: 0.45, emissive: 0x100e16, emissiveIntensity: 0.2 });
  const initialLayout = [
    ['bR','bN','bB','bQ','bK','bB','bN','bR'],
    ['bP','bP','bP','bP','bP','bP','bP','bP'],
    Array(8).fill(null), Array(8).fill(null), Array(8).fill(null), Array(8).fill(null),
    ['wP','wP','wP','wP','wP','wP','wP','wP'],
    ['wR','wN','wB','wQ','wK','wB','wN','wR']
  ];

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = initialLayout[r][c];
      if (!p) continue;
      const color = p[0], type = p[1];
      const pMesh = create3DPiece(type, color, matWhitePiece, matBlackPiece);
      const sqX = (3.5 - r) * SQ_SZ;
      const sqZ = (c - 3.5) * SQ_SZ;
      pMesh.position.set(sqX, 0.028, sqZ);
      pMesh.userData = { isPiece: true, r, c, type, color };
      chessBoardG.add(pMesh);
      piece3DMeshes[r][c] = pMesh;
    }
  }

  const rg = new THREE.Group();
  rg.position.set(0.72, 0.115, -1.72);
  rg.rotation.y = -Math.PI / 2 - 0.25;
  room.add(rg);
  roboPawnGroup = rg;

  const roboTeal = std({ color: 0x1ea896, roughness: 0.35, metalness: 0.35 });
  const roboSilver = std({ color: 0xd8e0e8, roughness: 0.25, metalness: 0.65 });
  const roboGold = std({ color: 0xffd500, roughness: 0.25, metalness: 0.85, emissive: 0xffa800, emissiveIntensity: 0.15 });
  const roboDark = std({ color: 0x0c141e, roughness: 0.6 });

  cyl(0.14, 0.17, 0.16, roboTeal, 0, 0.08, 0, rg, 20);
  cyl(0.172, 0.172, 0.025, roboGold, 0, 0.02, 0, rg, 20);

  const chest = add(new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.12, 6, 18), roboTeal), rg);
  chest.position.set(0, 0.24, 0); chest.scale.set(1.1, 1, 0.85);
  rbox(0.14, 0.12, 0.02, 0.008, roboSilver, 0.07, 0.24, 0, rg);
  sphere(0.016, roboGold, 0.082, 0.265, 0, rg, 12, 10);
  cyl(0.012, 0.022, 0.035, roboGold, 0.082, 0.235, 0, rg, 14);

  cyl(0.055, 0.055, 0.03, roboGold, 0, 0.34, 0, rg, 16);
  rbox(0.17, 0.15, 0.15, 0.02, roboTeal, 0, 0.44, 0, rg);
  rbox(0.015, 0.115, 0.12, 0.006, roboDark, 0.085, 0.44, 0, rg);

  roboFaceTex = canvasTex(256, 256, (ctx) => {
    roboFaceCtx = ctx;
    drawRoboFace('happy');
  });
  const faceScreen = plane(0.11, 0.105, basic({ map: roboFaceTex, toneMapped: false }), 0.094, 0.44, 0, rg);
  faceScreen.rotation.y = Math.PI / 2;

  cyl(0.008, 0.008, 0.09, roboGold, 0, 0.55, 0, rg, 10);
  sphere(0.025, std({ color: 0xffd500, emissive: 0xffaa00, emissiveIntensity: 0.9, roughness: 0.2 }), 0, 0.60, 0, rg, 16, 12);
  const orbLight = new THREE.PointLight(0xffd500, 0.8, 1.5, 2);
  orbLight.position.set(0, 0.60, 0); rg.add(orbLight);
  roboAntennaLight = orbLight;

  for (const s of [-1, 1]) {
    sphere(0.035, roboSilver, 0, 0.27, s * 0.13, rg, 12, 10);
    limb(0.022, V3(0, 0.27, s * 0.13), V3(0.12, 0.21, s * 0.11), roboTeal, rg);
    sphere(0.024, roboGold, 0.12, 0.21, s * 0.11, rg, 10, 8);
    limb(0.018, V3(0.12, 0.21, s * 0.11), V3(0.24, 0.23, s * 0.06), roboTeal, rg);
    const hand = cyl(0.018, 0.018, 0.02, roboSilver, 0.24, 0.23, s * 0.06, rg, 12);
    hand.rotation.z = Math.PI / 2;
  }

  rg.traverse(o => { if (o.isMesh) chessHit.push(o); });
}

if (teaRoomGroup) {
  setupTeaRoomChess(teaRoomGroup);
}

function move3DPiece(fromR, fromC, toR, toC, isCaptured) {
  const mesh = piece3DMeshes[fromR][fromC];
  if (!mesh) return;

  const targetX = (3.5 - toR) * 0.048;
  const targetZ = (toC - 3.5) * 0.048;
  const startX = mesh.position.x;
  const startZ = mesh.position.z;
  const startY = mesh.position.y;

  const destMesh = piece3DMeshes[toR][toC];
  if (destMesh) {
    const isW = destMesh.userData.color === 'w';
    const sideX = isW ? -0.26 : 0.26;
    const sideZ = -0.16 + (Math.random() * 0.32);
    active3DAnimations.push({
      mesh: destMesh,
      x0: destMesh.position.x, y0: destMesh.position.y, z0: destMesh.position.z,
      x1: sideX, y1: startY, z1: sideZ,
      arcH: 0.04, t: 0, dur: 0.42
    });
  }

  active3DAnimations.push({
    mesh,
    x0: startX, y0: startY, z0: startZ,
    x1: targetX, y1: startY, z1: targetZ,
    arcH: 0.035, t: 0, dur: 0.38,
    onDone: () => {
      mesh.position.set(targetX, startY, targetZ);
    }
  });

  piece3DMeshes[toR][toC] = mesh;
  piece3DMeshes[fromR][fromC] = null;
  mesh.userData.r = toR;
  mesh.userData.c = toC;
}

/* ========================================================================
   WEB AUDIO SOUND SYNTHESIZER FOR CHESS & MOVEMENT
   ======================================================================== */
let chessAudioCtx = null;
function playChessSound(type) {
  try {
    if (!chessAudioCtx) chessAudioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (chessAudioCtx.state === 'suspended') chessAudioCtx.resume();
    const t = chessAudioCtx.currentTime;
    if (type === 'move') {
      const osc = chessAudioCtx.createOscillator();
      const gain = chessAudioCtx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(190, t);
      osc.frequency.exponentialRampToValueAtTime(75, t + 0.075);
      gain.gain.setValueAtTime(0.28, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.075);
      osc.connect(gain); gain.connect(chessAudioCtx.destination);
      osc.start(t); osc.stop(t + 0.075);
    } else if (type === 'capture') {
      const osc = chessAudioCtx.createOscillator();
      const gain = chessAudioCtx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(230, t);
      osc.frequency.exponentialRampToValueAtTime(120, t + 0.13);
      gain.gain.setValueAtTime(0.18, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
      osc.connect(gain); gain.connect(chessAudioCtx.destination);
      osc.start(t); osc.stop(t + 0.13);
    } else if (type === 'check') {
      [ [440, 0], [660, 0.09] ].forEach(([freq, delay]) => {
        const osc = chessAudioCtx.createOscillator();
        const gain = chessAudioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t + delay);
        gain.gain.setValueAtTime(0.22, t + delay);
        gain.gain.exponentialRampToValueAtTime(0.001, t + delay + 0.11);
        osc.connect(gain); gain.connect(chessAudioCtx.destination);
        osc.start(t + delay); osc.stop(t + delay + 0.11);
      });
    } else if (type === 'bot') {
      const osc = chessAudioCtx.createOscillator();
      const gain = chessAudioCtx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(520, t);
      osc.frequency.linearRampToValueAtTime(880, t + 0.08);
      gain.gain.setValueAtTime(0.12, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
      osc.connect(gain); gain.connect(chessAudioCtx.destination);
      osc.start(t); osc.stop(t + 0.08);
    } else if (type === 'win') {
      [523.25, 659.25, 783.99, 1046.50].forEach((f, idx) => {
        const osc = chessAudioCtx.createOscillator();
        const gain = chessAudioCtx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, t + idx * 0.11);
        gain.gain.setValueAtTime(0.28, t + idx * 0.11);
        gain.gain.exponentialRampToValueAtTime(0.001, t + idx * 0.11 + 0.22);
        osc.connect(gain); gain.connect(chessAudioCtx.destination);
        osc.start(t + idx * 0.11); osc.stop(t + idx * 0.11 + 0.22);
      });
    } else if (type === 'step') {
      const osc = chessAudioCtx.createOscillator();
      const gain = chessAudioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(140, t);
      osc.frequency.exponentialRampToValueAtTime(60, t + 0.045);
      gain.gain.setValueAtTime(0.06, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
      osc.connect(gain); gain.connect(chessAudioCtx.destination);
      osc.start(t); osc.stop(t + 0.045);
    }
  } catch(e) {}
}

/* ========================================================================
   FULL CHESS ENGINE & ROBO-PAWN AI (SALLY UX LEAD)
   ======================================================================== */
const PIECE_GLYPHS = {
  wK: '♔', wQ: '♕', wR: '♖', wB: '♗', wN: '♘', wP: '♙',
  bK: '♚', bQ: '♛', bR: '♜', bB: '♝', bN: '♞', bP: '♟'
};

const PIECE_VALUES = { P: 100, N: 320, B: 330, R: 500, Q: 900, K: 20000 };

/* ---------- 3D chess presentation; chessGame remains the rules source ---------- */
const chess3D = { renderer:null, scene:null, camera:null, boardGroup:null, pieces:new Map(), raycaster:new THREE.Raycaster(), pointer:new THREE.Vector2(), active:false, battle:null, lastPly:0, flipped:false };
function createChess3DPiece(code, row, col) {
  const group = new THREE.Group();
  const white = code[0] === 'w';
  const stone = new THREE.MeshStandardMaterial({ color:white ? 0xf4e8ca : 0x27374b, roughness:.68, metalness:.12 });
  const trim = new THREE.MeshStandardMaterial({ color:white ? 0xc79743 : 0x53c9bd, roughness:.45, metalness:.42 });
  const dark = new THREE.MeshStandardMaterial({ color:white ? 0x493920 : 0x101722, roughness:.6 });
  const type = code[1];
  const base = new THREE.Mesh(new THREE.CylinderGeometry(.36,.43,.15,24), trim); base.position.y=.075; group.add(base);
  const body = new THREE.Mesh(type==='P' ? new THREE.CylinderGeometry(.16,.28,.4,16) : new THREE.CylinderGeometry(.23,.31,.55,20), stone); body.position.y=.39; group.add(body);
  const headGeo = type==='N' ? new THREE.BoxGeometry(.38,.34,.27) : type==='R' ? new THREE.BoxGeometry(.35,.2,.35) : type==='B' ? new THREE.ConeGeometry(.23,.43,8) : type==='Q' ? new THREE.IcosahedronGeometry(.27,0) : type==='K' ? new THREE.CylinderGeometry(.22,.18,.32,8) : new THREE.SphereGeometry(.2,16,12);
  const head = new THREE.Mesh(headGeo, type==='P' ? trim : stone); head.position.y= type==='P' ? .72 : .79; group.add(head);
  if (type==='R') { for(let i=0;i<4;i++){const tooth=new THREE.Mesh(new THREE.BoxGeometry(.09,.12,.09),trim);tooth.position.set(Math.cos(i*Math.PI/2)*.12,.95,Math.sin(i*Math.PI/2)*.12);group.add(tooth);} }
  if (type==='B') {const staff=new THREE.Mesh(new THREE.CylinderGeometry(.025,.035,.78,8),trim);staff.position.set(.31,.57,0);group.add(staff);const orb=new THREE.Mesh(new THREE.SphereGeometry(.09,12,10),trim);orb.position.set(.31,1.01,0);group.add(orb);}
  if (type==='K') { const cross=new THREE.Mesh(new THREE.BoxGeometry(.07,.29,.07),trim);cross.position.y=1.1;group.add(cross);const arm=new THREE.Mesh(new THREE.BoxGeometry(.22,.07,.07),trim);arm.position.y=1.13;group.add(arm); }
  if (type==='N') {const snout=new THREE.Mesh(new THREE.ConeGeometry(.09,.24,8),trim);snout.rotation.x=Math.PI/2;snout.position.set(0,.77,.19);group.add(snout);}
  const eyeMat = new THREE.MeshBasicMaterial({color:white?0x30291f:0x6cf5e7});
  for(const side of [-1,1]){const eye=new THREE.Mesh(new THREE.SphereGeometry(.035,8,6),eyeMat);eye.position.set(side*.075,.79,.19);group.add(eye);}
  group.position.set(col-3.5,0,row-3.5);
  group.userData.square=[row,col];
  return group;
}
function ensureChess3D() {
  if(chess3D.renderer) return true;
  const canvas=document.getElementById('chm-3d-canvas');
  try {
    chess3D.renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false});
    chess3D.renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.5));
    chess3D.renderer.outputColorSpace=THREE.SRGBColorSpace;
    chess3D.scene=new THREE.Scene(); chess3D.scene.background=new THREE.Color(0x182a45);
    chess3D.camera=new THREE.OrthographicCamera(-4.55,4.55,4.55,-4.55,.1,50);
    chess3D.camera.position.set(0,12,0);chess3D.camera.up.set(0,0,-1);chess3D.camera.lookAt(0,0,0);
    chess3D.scene.add(new THREE.HemisphereLight(0xffffff,0x52617b,2.1));
    const key=new THREE.DirectionalLight(0xffe6b8,3);key.position.set(-4,9,6);chess3D.scene.add(key);
    chess3D.boardGroup=new THREE.Group();chess3D.scene.add(chess3D.boardGroup);
    const squares=[];
    for(let r=0;r<8;r++)for(let c=0;c<8;c++){
      const tile=new THREE.Mesh(new THREE.BoxGeometry(.98,.15,.98),new THREE.MeshStandardMaterial({color:(r+c)%2?0x80502f:0xe4cda3,roughness:.78}));
      tile.position.set(c-3.5,-.09,r-3.5);tile.userData.square=[r,c];chess3D.boardGroup.add(tile);squares.push(tile);
    }
    chess3D.boardGroup.userData.squares=squares;
    chess3D.renderer.domElement.addEventListener('pointerup',onChess3DPointer);
    new ResizeObserver(resizeChess3D).observe(document.getElementById('chm-3d-wrap'));
    chess3D.active=true;resizeChess3D();return true;
  } catch(error) {
    console.warn('3D chess unavailable; keeping the 2D board.',error);
    document.getElementById('chm-3d-wrap').hidden=true;
    document.getElementById('chm-board').hidden=false;
    document.getElementById('chm-view-toggle').hidden=true;
    return false;
  }
}
function resizeChess3D(){
  if(!chess3D.renderer)return;
  const wrap=document.getElementById('chm-3d-wrap'),w=wrap.clientWidth,h=wrap.clientHeight;
  if(!w||!h)return;
  chess3D.renderer.setSize(w,h,false);
  const view=4.55,aspect=w/h;chess3D.camera.left=-view*aspect;chess3D.camera.right=view*aspect;chess3D.camera.top=view;chess3D.camera.bottom=-view;chess3D.camera.updateProjectionMatrix();
  chess3D.renderer.render(chess3D.scene,chess3D.camera);
}
function updateChessBoardOrientation(){
  const flipped=Boolean(chess3D.flipped),stage=document.getElementById('chm-board-stage');
  stage?.classList.toggle('is-flipped',flipped);
  const files=flipped?'hgfedcba':'abcdefgh',ranks=flipped?'12345678':'87654321';
  const fileEl=document.getElementById('chm-file-coords'),rankEl=document.getElementById('chm-rank-coords');
  if(fileEl)fileEl.innerHTML=[...files].map(file=>`<span>${file}</span>`).join('');
  if(rankEl)rankEl.innerHTML=[...ranks].map(rank=>`<span>${rank}</span>`).join('');
  if(chess3D.camera){chess3D.camera.up.set(0,0,flipped?1:-1);chess3D.camera.lookAt(0,0,0);}
}
function renderChess3D(game){
  if(!chess3D.renderer||!chess3D.active)return;
  const viewingHistory=game.viewPly!==null,board=game.boardForView();
  const newMove=!viewingHistory&&game.history.length>chess3D.lastPly?game.history[game.history.length-1]:null;
  if(!viewingHistory)chess3D.lastPly=game.history.length;
  if(chess3D.battle&&(game.pendingBattle||newMove||viewingHistory))clearChessBattle(false);
  const preserveBattle=Boolean(chess3D.battle);
  if(!preserveBattle){
    for(const [key,obj] of chess3D.pieces){chess3D.scene.remove(obj);obj.traverse(n=>{if(n.geometry)n.geometry.dispose();if(n.material)n.material.dispose();});}
    chess3D.pieces.clear();
    for(let r=0;r<8;r++)for(let c=0;c<8;c++){
      const piece=board[r]?.[c];if(!piece)continue;
      const group=createChess3DPiece(piece,r,c);group.userData.square=[r,c];group.userData.piece=piece;chess3D.scene.add(group);chess3D.pieces.set(`${r},${c}`,group);
    }
  }
  for(const tile of chess3D.boardGroup.userData.squares){
    const [r,c]=tile.userData.square,legal=game.legalMoves.some(m=>m.to[0]===r&&m.to[1]===c);
    const selected=game.selectedSquare&&game.selectedSquare[0]===r&&game.selectedSquare[1]===c;
    const hinted=game.hintSquares&&([game.hintSquares.from,game.hintSquares.to].some(s=>s[0]===r&&s[1]===c));
    tile.material.color.set(selected?0xffd500:hinted?0xffb52e:legal?0x57c9a6:((r+c)%2?0x80502f:0xe4cda3));
  }
  if(game.pendingBattle&&!viewingHistory){const battle=game.pendingBattle;game.pendingBattle=null;startChessBattle(battle);}
  else if(newMove){
    const mover=chess3D.pieces.get(`${newMove.to[0]},${newMove.to[1]}`);
    if(mover){const from=newMove.from,to=newMove.to,start=performance.now(),duration=matchMedia('(prefers-reduced-motion: reduce)').matches?1:260;const step=now=>{const p=Math.min(1,(now-start)/duration),ease=p*p*(3-2*p);mover.position.set((from[1]-3.5)*(1-ease)+(to[1]-3.5)*ease,Math.sin(p*Math.PI)*.11,(from[0]-3.5)*(1-ease)+(to[0]-3.5)*ease);chess3D.renderer.render(chess3D.scene,chess3D.camera);if(p<1)requestAnimationFrame(step);};requestAnimationFrame(step);}
  }
  resizeChess3D();
}
function finishChessBattle(){
  if(!chess3D.battle)return;
  clearChessBattle(false);renderChess3D(chessGame);
}
function clearChessBattle(renderAfter=false){
  if(!chess3D.battle)return;
  const {attacker,defender,stars,ring,dust}=chess3D.battle;
  for(const object of [attacker,defender,stars,ring,dust])if(object){
    chess3D.scene.remove(object);
    object.geometry?.dispose();
    if(Array.isArray(object.material))object.material.forEach(material=>material.dispose());else object.material?.dispose();
  }
  chess3D.battle=null;document.getElementById('chm-battle-skip').hidden=true;
  if(renderAfter)renderChess3D(chessGame);
}
function startChessBattle({piece,captured,from,to}){
  if(!chess3D.renderer)return;
  if(chess3D.battle)clearChessBattle(false);
  const attacker=chess3D.pieces.get(`${to[0]},${to[1]}`),defender=createChess3DPiece(captured,to[0],to[1]);
  if(!attacker)return;
  defender.position.x+=.16;defender.position.z-=.16;chess3D.scene.add(defender);
  const starGeo=new THREE.BufferGeometry(),coords=[];
  for(let i=0;i<32;i++){const a=i/32*Math.PI*2;coords.push(to[1]-3.5+Math.cos(a)*(.28+Math.random()*.3),.65+Math.random()*.65,to[0]-3.5+Math.sin(a)*(.28+Math.random()*.3));}
  starGeo.setAttribute('position',new THREE.Float32BufferAttribute(coords,3));
  const type=piece[1],color=type==='Q'?0x9c7bff:type==='B'?0x72e9da:type==='R'?0xff934f:type==='N'?0x68b8ff:0xffdf58;
  const stars=new THREE.Points(starGeo,new THREE.PointsMaterial({color,size:.2,transparent:true,opacity:1}));chess3D.scene.add(stars);
  const ring=new THREE.Mesh(new THREE.TorusGeometry(.42,.045,8,36),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.9}));ring.rotation.x=Math.PI/2;ring.position.set(to[1]-3.5,.025,to[0]-3.5);chess3D.scene.add(ring);
  const dust=new THREE.Mesh(new THREE.SphereGeometry(.32,12,8),new THREE.MeshBasicMaterial({color:0xd5d8ce,transparent:true,opacity:.4,depthWrite:false}));dust.scale.set(1,.12,1);dust.position.set(to[1]-3.5,.08,to[0]-3.5);chess3D.scene.add(dust);
  const dx=to[1]-from[1],dz=to[0]-from[0],length=Math.hypot(dx,dz)||1;
  chess3D.battle={attacker,defender,stars,ring,dust,start:performance.now(),from,to,type,dx:dx/length,dz:dz/length};
  document.getElementById('chm-battle-skip').hidden=false;
  const tick=now=>{
    if(!chess3D.battle)return;
    const b=chess3D.battle,duration=matchMedia('(prefers-reduced-motion: reduce)').matches?1:1700,p=Math.min(1,(now-b.start)/duration),ease=p*p*(3-2*p);
    const travel=Math.min(1,p/.42),travelEase=travel*travel*(3-2*travel);
    const push=b.type==='R'?1.55:b.type==='P'?1.15:1.32;
    const sideAmp=b.type==='N'?0.54:b.type==='Q'?0.58:b.type==='B'?0.44:b.type==='K'?0.38:b.type==='P'?0.3:0.26;
    const sideArc=Math.sin(Math.min(1,Math.max(0,(p-.34)/.62))*Math.PI)*sideAmp;
    const bump=Math.sin(p*Math.PI)*(b.type==='P'?0.34:0.22);
    b.attacker.position.set((b.from[1]-3.5)*(1-travelEase)+(b.to[1]-3.5)*travelEase-b.dz*sideArc,bump,(b.from[0]-3.5)*(1-travelEase)+(b.to[0]-3.5)*travelEase+b.dx*sideArc);
    const spin=b.type==='Q'?Math.PI*4:b.type==='N'?Math.PI*1.1:b.type==='B'?Math.PI*.7:Math.PI*1.5;
    b.attacker.rotation.y=Math.sin(p*Math.PI)*spin;
    b.attacker.scale.setScalar(1+.13*Math.sin(p*Math.PI));
    const knock=Math.max(0,Math.min(1,(p-.22)/.78));
    b.defender.position.set((b.to[1]-3.5)+b.dx*push*knock,.02+Math.sin(knock*Math.PI)*.08,(b.to[0]-3.5)+b.dz*push*knock);
    b.defender.rotation.y=knock*Math.PI*2.2;b.defender.rotation.z=knock*.12;
    const vanish=Math.max(0,Math.min(1,(p-.72)/.28));
    b.defender.scale.setScalar(Math.max(.06,1-vanish*.94));
    b.ring.scale.setScalar(.45+1.8*p);b.ring.material.opacity=.9*(1-p);
    b.dust.scale.set(.6+1.2*p,.12,.6+1.2*p);b.dust.material.opacity=.4*(1-p);
    b.stars.material.opacity=1-p;
    chess3D.renderer.render(chess3D.scene,chess3D.camera);
    if(p<1)requestAnimationFrame(tick);else finishChessBattle();
  };
  requestAnimationFrame(tick);
}
function onChess3DPointer(event){
  if(!chess3D.renderer||!chessGame.board.length)return;
  const rect=event.currentTarget.getBoundingClientRect();chess3D.pointer.set((event.clientX-rect.left)/rect.width*2-1,-((event.clientY-rect.top)/rect.height)*2+1);
  chess3D.raycaster.setFromCamera(chess3D.pointer,chess3D.camera);
  const hits=chess3D.raycaster.intersectObjects([...chess3D.pieces.values(),...chess3D.boardGroup.userData.squares],true);
  if(!hits.length)return;
  let node=hits[0].object;while(node&&!node.userData.square)node=node.parent;
  if(node?.userData.square)chessGame.onSquareClick(...node.userData.square);
}

const chessGame = {
  board: [],
  turn: 'w',
  humanColor: 'w',
  botColor: 'b',
  selectedSquare: null,
  legalMoves: [],
  history: [],
  capturedW: [],
  capturedB: [],
  botLevel: 750, // 500, 750, 1000
  isThinking: false,
  gameOver: false,
  status: "Vihaan's turn! Make your move.",
  hintSquares: null,
  pendingBattle: null,
  viewPly: null,
  renderedPly: 0,

  showColorChoice() {
    document.getElementById('chm-color-picker').hidden = false;
    document.getElementById('chm-game-body').hidden = true;
  },

  init(humanColor = 'w') {
    if(chess3D.battle)finishChessBattle();
    chess3D.lastPly=0;
    this.humanColor = humanColor;
    this.botColor = humanColor === 'w' ? 'b' : 'w';
    chess3D.flipped = humanColor === 'b';
    this.board = [
      ['bR','bN','bB','bQ','bK','bB','bN','bR'],
      ['bP','bP','bP','bP','bP','bP','bP','bP'],
      Array(8).fill(null), Array(8).fill(null), Array(8).fill(null), Array(8).fill(null),
      ['wP','wP','wP','wP','wP','wP','wP','wP'],
      ['wR','wN','wB','wQ','wK','wB','wN','wR']
    ];
    this.turn = 'w';
    this.selectedSquare = null;
    this.legalMoves = [];
    this.history = [];
    this.capturedW = [];
    this.capturedB = [];
    this.isThinking = false;
    this.gameOver = false;
    this.hintSquares = null;
    this.pendingBattle = null;
    this.viewPly = null;
    this.renderedPly = 0;
    this.status = humanColor === 'w' ? "Your turn! Make your move." : "Robo-Pawn is calculating...";
    document.getElementById('chm-color-picker').hidden = true;
    document.getElementById('chm-game-body').hidden = false;
    const has3D=ensureChess3D();
    document.getElementById('chm-3d-wrap').hidden = !has3D;
    document.getElementById('chm-board').hidden = has3D;
    document.getElementById('chm-view-toggle').hidden = !has3D;
    document.getElementById('chm-view-toggle').textContent = '▦ Switch to 2D board';
    document.getElementById('chm-view-toggle').setAttribute('aria-pressed',String(has3D));
    updateChessBoardOrientation();
    document.getElementById('chm-color-label').textContent = `You play ${humanColor === 'w' ? 'White' : 'Black'}, robot plays ${humanColor === 'w' ? 'Black' : 'White'}.`;
    drawRoboFace('happy');
    this.updateSpeech("Beep boop! Ready for a friendly match, Vihaan? Show me your Crowder College Open tactics!");
    this.render();
    if (this.turn === this.botColor) {
      this.isThinking = true;
      drawRoboFace('thinking');
      setTimeout(() => this.makeBotMove(), 650);
    }
  },

  updateSpeech(msg) {
    const el = document.getElementById('chm-bubble-msg');
    if (el) el.innerHTML = msg;
  },

  inBounds(r, c) { return r >= 0 && r < 8 && c >= 0 && c < 8; },

  boardForView() {
    if (this.viewPly === null) return this.board;
    const board = [
      ['bR','bN','bB','bQ','bK','bB','bN','bR'], ['bP','bP','bP','bP','bP','bP','bP','bP'],
      Array(8).fill(null), Array(8).fill(null), Array(8).fill(null), Array(8).fill(null),
      ['wP','wP','wP','wP','wP','wP','wP','wP'], ['wR','wN','wB','wQ','wK','wB','wN','wR']
    ];
    for (const move of this.history.slice(0, this.viewPly)) {
      const [fr,fc]=move.from,[tr,tc]=move.to;
      let piece=board[fr][fc];
      if(!piece)continue;
      if(move.piece)piece=move.piece;
      board[tr][tc]=piece;board[fr][fc]=null;
    }
    return board;
  },

  navigateMoves(action) {
    const current=this.viewPly===null?this.history.length:this.viewPly;
    const next=Number.isInteger(action)?Math.max(0,Math.min(this.history.length,action)):action==='first'?0:action==='prev'?Math.max(0,current-1):action==='next'?Math.min(this.history.length,current+1):null;
    this.viewPly=next===this.history.length?null:next;
    this.selectedSquare=null;this.legalMoves=[];this.render();
    if(!document.getElementById('chm-3d-wrap').hidden)renderChess3D(this);
  },

  flipBoard() {
    chess3D.flipped=!chess3D.flipped;updateChessBoardOrientation();
    if(!document.getElementById('chm-3d-wrap').hidden)renderChess3D(this);
    else this.render();
  },

  generatePseudoMoves(b, color) {
    const moves = [];
    const opp = color === 'w' ? 'b' : 'w';
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = b[r][c];
        if (!p || p[0] !== color) continue;
        const type = p[1];
        if (type === 'P') {
          const dir = color === 'w' ? -1 : 1;
          const startR = color === 'w' ? 6 : 1;
          if (this.inBounds(r + dir, c) && !b[r + dir][c]) {
            moves.push({ from: [r, c], to: [r + dir, c] });
            if (r === startR && !b[r + 2 * dir][c]) {
              moves.push({ from: [r, c], to: [r + 2 * dir, c] });
            }
          }
          for (const dc of [-1, 1]) {
            const nr = r + dir, nc = c + dc;
            if (this.inBounds(nr, nc) && b[nr][nc] && b[nr][nc][0] === opp) {
              moves.push({ from: [r, c], to: [nr, nc], capture: b[nr][nc] });
            }
          }
        } else if (type === 'N') {
          const deltas = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
          for (const [dr, dc] of deltas) {
            const nr = r + dr, nc = c + dc;
            if (this.inBounds(nr, nc) && (!b[nr][nc] || b[nr][nc][0] === opp)) {
              moves.push({ from: [r, c], to: [nr, nc], capture: b[nr][nc] });
            }
          }
        } else if (type === 'B' || type === 'R' || type === 'Q') {
          const dirs = [];
          if (type === 'B' || type === 'Q') dirs.push([-1,-1],[-1,1],[1,-1],[1,1]);
          if (type === 'R' || type === 'Q') dirs.push([-1,0],[1,0],[0,-1],[0,1]);
          for (const [dr, dc] of dirs) {
            let nr = r + dr, nc = c + dc;
            while (this.inBounds(nr, nc)) {
              if (!b[nr][nc]) {
                moves.push({ from: [r, c], to: [nr, nc] });
              } else {
                if (b[nr][nc][0] === opp) moves.push({ from: [r, c], to: [nr, nc], capture: b[nr][nc] });
                break;
              }
              nr += dr; nc += dc;
            }
          }
        } else if (type === 'K') {
          const deltas = [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]];
          for (const [dr, dc] of deltas) {
            const nr = r + dr, nc = c + dc;
            if (this.inBounds(nr, nc) && (!b[nr][nc] || b[nr][nc][0] === opp)) {
              moves.push({ from: [r, c], to: [nr, nc], capture: b[nr][nc] });
            }
          }
        }
      }
    }
    return moves;
  },

  isKingInCheck(b, color) {
    let kr = -1, kc = -1;
    const opp = color === 'w' ? 'b' : 'w';
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        if (b[r][c] === color + 'K') { kr = r; kc = c; break; }
      }
      if (kr !== -1) break;
    }
    if (kr === -1) return false;

    // Knight attacks
    const kDeltas = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
    for (const [dr, dc] of kDeltas) {
      const nr = kr + dr, nc = kc + dc;
      if (this.inBounds(nr, nc) && b[nr][nc] === opp + 'N') return true;
    }
    // Pawn attacks
    const pDir = color === 'w' ? -1 : 1;
    for (const dc of [-1, 1]) {
      const nr = kr + pDir, nc = kc + dc;
      if (this.inBounds(nr, nc) && b[nr][nc] === opp + 'P') return true;
    }
    // Straight attacks
    for (const [dr, dc] of [[-1,0],[1,0],[0,-1],[0,1]]) {
      let nr = kr + dr, nc = kc + dc;
      while (this.inBounds(nr, nc)) {
        if (b[nr][nc]) {
          if (b[nr][nc] === opp + 'R' || b[nr][nc] === opp + 'Q') return true;
          break;
        }
        nr += dr; nc += dc;
      }
    }
    // Diagonal attacks
    for (const [dr, dc] of [[-1,-1],[-1,1],[1,-1],[1,1]]) {
      let nr = kr + dr, nc = kc + dc;
      while (this.inBounds(nr, nc)) {
        if (b[nr][nc]) {
          if (b[nr][nc] === opp + 'B' || b[nr][nc] === opp + 'Q') return true;
          break;
        }
        nr += dr; nc += dc;
      }
    }
    // King adjacent
    for (const [dr, dc] of [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]]) {
      const nr = kr + dr, nc = kc + dc;
      if (this.inBounds(nr, nc) && b[nr][nc] === opp + 'K') return true;
    }
    return false;
  },

  getLegalMoves(color) {
    const pseudo = this.generatePseudoMoves(this.board, color);
    const legal = [];
    for (const m of pseudo) {
      const [fr, fc] = m.from, [tr, tc] = m.to;
      const savedDest = this.board[tr][tc];
      const savedSrc = this.board[fr][fc];
      this.board[tr][tc] = savedSrc;
      this.board[fr][fc] = null;
      if (!this.isKingInCheck(this.board, color)) {
        legal.push(m);
      }
      this.board[fr][fc] = savedSrc;
      this.board[tr][tc] = savedDest;
    }
    return legal;
  },

  makeMove(fromR, fromC, toR, toC) {
    if (this.gameOver) return;
    const piece = this.board[fromR][fromC];
    if (!piece) return;
    const destPiece = this.board[toR][toC];
    const isW = piece[0] === 'w';
    if(destPiece&&!document.getElementById('chm-3d-wrap').hidden)this.pendingBattle={piece,captured:destPiece,from:[fromR,fromC],to:[toR,toC]};

    // Promotion
    let finalPiece = piece;
    if (piece[1] === 'P') {
      if ((isW && toR === 0) || (!isW && toR === 7)) finalPiece = piece[0] + 'Q';
    }

    if (destPiece) {
      if (destPiece[0] === 'w') this.capturedW.push(destPiece);
      else this.capturedB.push(destPiece);
    }

    this.board[toR][toC] = finalPiece;
    this.board[fromR][fromC] = null;
    this.selectedSquare = null;
    this.legalMoves = [];
    this.hintSquares = null;

    // Notation
    const files = 'abcdefgh', ranks = '87654321';
    const moveNotation = (destPiece ? (piece[1] === 'P' ? files[fromC] : piece[1]) + 'x' : (piece[1] === 'P' ? '' : piece[1])) + files[toC] + ranks[toR];
    this.history.push({ color: piece[0], piece: finalPiece, captured: destPiece, move: moveNotation, from: [fromR, fromC], to: [toR, toC] });
    this.viewPly = null;

    // 3D Piece animation
    move3DPiece(fromR, fromC, toR, toC, destPiece);

    // Audio
    if (destPiece) playChessSound('capture');
    else playChessSound('move');

    // Check next turn
    const nextColor = isW ? 'b' : 'w';
    this.turn = nextColor;
    const nextLegal = this.getLegalMoves(nextColor);
    const inCheck = this.isKingInCheck(this.board, nextColor);

    if (inCheck) {
      playChessSound('check');
      drawRoboFace('check');
      if (nextColor === this.botColor) {
        this.updateSpeech("BEEP BEEP! Check! Let me calculate my escape...");
      } else {
        this.updateSpeech("Check, Vihaan! Watch your King!");
      }
    }

    if (nextLegal.length === 0) {
      this.gameOver = true;
      if (inCheck) {
        if (nextColor === this.botColor) {
          playChessSound('win');
          drawRoboFace('win');
          this.status = "🏆 CHECKMATE! You win!";
          this.updateSpeech("CHECKMATE! 🏆 Outstanding tactics!");
        } else {
          this.status = "Checkmate! Robo-Pawn found a clever move. Ready for another game?";
          this.updateSpeech("Checkmate! Beep boop! That was a clever move. Ready for another game?");
        }
      } else {
        this.status = "STALEMATE! Game drawn.";
        this.updateSpeech("Stalemate! A hard-fought draw! High Elo defense!");
      }
      this.render();
      return;
    }

    this.status = this.turn === this.humanColor ? "Your turn! Make your move." : "Robo-Pawn is calculating...";
    this.render();

    if (this.turn === this.botColor && !this.gameOver) {
      this.isThinking = true;
      drawRoboFace('thinking');
      const playWhenReady=()=>{if(chess3D.battle){setTimeout(playWhenReady,80);return;}this.makeBotMove();};
      setTimeout(playWhenReady,650);
    }
  },

  evalBoard(b) {
    let score = 0;
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = b[r][c];
        if (!p) continue;
        const val = PIECE_VALUES[p[1]] || 0;
        const centerDist = Math.abs(r - 3.5) + Math.abs(c - 3.5);
        const centerBonus = Math.max(0, 18 - centerDist * 4);
        const total = val + centerBonus;
        if (p[0] === 'b') score += total;
        else score -= total;
      }
    }
    return score;
  },

  makeBotMove() {
    if (this.gameOver || this.turn !== this.botColor) return;
    const legal = this.getLegalMoves(this.botColor);
    if (!legal.length) return;

    let chosenMove = null;
    const scoredMoves = [];

    for (const m of legal) {
      const [fr, fc] = m.from, [tr, tc] = m.to;
      const savedDest = this.board[tr][tc];
      const savedSrc = this.board[fr][fc];
      this.board[tr][tc] = savedSrc;
      this.board[fr][fc] = null;
      let score = this.evalBoard(this.board);
      if (m.capture) score += (PIECE_VALUES[m.capture[1]] || 0) * (this.botColor === 'b' ? 1.5 : -1.5);
      if (this.isKingInCheck(this.board, this.humanColor)) score += this.botColor === 'b' ? 80 : -80;
      this.board[fr][fc] = savedSrc;
      this.board[tr][tc] = savedDest;
      scoredMoves.push({ move: m, score });
    }

    scoredMoves.sort((a, b) => this.botColor === 'b' ? b.score - a.score : a.score - b.score);

    if (this.botLevel === 500) {
      // Pawn-Bot: 60% chance best move, 40% random move
      chosenMove = Math.random() < 0.60 ? scoredMoves[0].move : scoredMoves[Math.floor(Math.random() * scoredMoves.length)].move;
    } else if (this.botLevel === 750) {
      // Knight-Bot: 85% chance top move (matches Vihaan 811)
      chosenMove = Math.random() < 0.85 ? scoredMoves[0].move : (scoredMoves[1]?.move || scoredMoves[0].move);
    } else {
      // Master-Bot: always best move
      chosenMove = scoredMoves[0].move;
    }

    this.isThinking = false;
    drawRoboFace('happy');
    playChessSound('bot');

    const botLines = [
      "Beep boop! Knight into action!",
      "Calculated! Defend your pieces, Vihaan!",
      "Pawn advance! Taking the center!",
      "Boop! Analyzing 811 Elo counter-attacks!",
      "Solid scholastic tactics! My move!"
    ];
    this.updateSpeech(botLines[Math.floor(Math.random() * botLines.length)]);

    this.makeMove(chosenMove.from[0], chosenMove.from[1], chosenMove.to[0], chosenMove.to[1]);
  },

  getTacticalHint() {
    if (this.turn !== this.humanColor || this.gameOver) return;
    const legal = this.getLegalMoves(this.humanColor);
    if (!legal.length) return;

    let bestMove = null, bestScore = this.humanColor === 'w' ? 999999 : -999999;
    for (const m of legal) {
      const [fr, fc] = m.from, [tr, tc] = m.to;
      const savedDest = this.board[tr][tc];
      const savedSrc = this.board[fr][fc];
      this.board[tr][tc] = savedSrc;
      this.board[fr][fc] = null;
      let score = this.evalBoard(this.board);
      if (m.capture) score += (PIECE_VALUES[m.capture[1]] || 0) * (this.humanColor === 'w' ? -1.5 : 1.5);
      if (this.isKingInCheck(this.board, this.botColor)) score += this.humanColor === 'b' ? 80 : -80;
      this.board[fr][fc] = savedSrc;
      this.board[tr][tc] = savedDest;
      if ((this.humanColor === 'w' && score < bestScore) || (this.humanColor === 'b' && score > bestScore)) {
        bestScore = score;
        bestMove = m;
      }
    }

    if (bestMove) {
      this.hintSquares = { from: bestMove.from, to: bestMove.to };
      const pieceName = { P: 'Pawn', N: 'Knight', B: 'Bishop', R: 'Rook', Q: 'Queen', K: 'King' }[this.board[bestMove.from[0]][bestMove.from[1]][1]];
      const files = 'abcdefgh', ranks = '87654321';
      const toSquare = files[bestMove.to[1]] + ranks[bestMove.to[0]];
      this.updateSpeech(`💡 Hint: Move your <b>${pieceName}</b> to <b>${toSquare}</b> for great tactical control!`);
      this.render();
    }
  },

  render() {
    const boardEl = document.getElementById('chm-board');
    if (!boardEl) return;
    boardEl.innerHTML = '';
    updateChessBoardOrientation();
    const board=this.boardForView(),viewing=this.viewPly!==null;
    const animateLatest=!viewing&&this.history.length>(this.renderedPly||0);
    const shownPly=viewing?this.viewPly:this.history.length;
    const lastMove=shownPly>0?this.history[shownPly-1]:null;
    for (let vr = 0; vr < 8; vr++) {
      for (let vc = 0; vc < 8; vc++) {
        const r=chess3D.flipped?7-vr:vr,c=chess3D.flipped?7-vc:vc;
        const sq = document.createElement('div');
        sq.className = 'chm-sq ' + ((r + c) % 2 === 0 ? 'light' : 'dark');
        const p = board[r][c];
        if (p) {
          const glyph=document.createElement('span');glyph.className='chm-piece-glyph';glyph.textContent=PIECE_GLYPHS[p]||'';
          if(animateLatest&&lastMove?.to[0]===r&&lastMove.to[1]===c){
            const flip=chess3D.flipped?-1:1,dx=(lastMove.from[1]-lastMove.to[1])*flip,dy=(lastMove.from[0]-lastMove.to[0])*flip;
            glyph.classList.add('is-moving');glyph.style.setProperty('--move-x',`${dx*100}%`);glyph.style.setProperty('--move-y',`${dy*100}%`);
          }
          sq.appendChild(glyph);
        }
        if(lastMove?.captured&&lastMove.to[0]===r&&lastMove.to[1]===c)sq.classList.add('capture-landed');

        if (this.selectedSquare && this.selectedSquare[0] === r && this.selectedSquare[1] === c) {
          sq.classList.add('selected');
        }
        if (lastMove && ((lastMove.from[0] === r && lastMove.from[1] === c) || (lastMove.to[0] === r && lastMove.to[1] === c))) {
          sq.classList.add('last-move');
        }

        const isLegal = !viewing && this.legalMoves.some(m => m.to[0] === r && m.to[1] === c);
        if (isLegal) {
          sq.classList.add(p ? 'capture' : 'legal');
        }

        if (this.hintSquares && ((this.hintSquares.from[0] === r && this.hintSquares.from[1] === c) || (this.hintSquares.to[0] === r && this.hintSquares.to[1] === c))) {
          sq.style.boxShadow = 'inset 0 0 0 3px #ffd500';
        }

        let dragStart = null, suppressClick = false;
        if (p && p[0] === this.humanColor) sq.style.touchAction = 'none';
        sq.addEventListener('pointerdown', e => {
          suppressClick = false;
          if (viewing || e.button !== 0 || !e.isPrimary || !p || p[0] !== this.humanColor ||
              this.turn !== this.humanColor || this.isThinking || this.gameOver) return;
          dragStart = { id: e.pointerId, x: e.clientX, y: e.clientY };
          sq.setPointerCapture(e.pointerId);
        });
        sq.addEventListener('pointerup', e => {
          if (!dragStart || dragStart.id !== e.pointerId) return;
          const start = dragStart;
          dragStart = null;
          if (Math.hypot(e.clientX - start.x, e.clientY - start.y) < 6) return;
          suppressClick = true;
          const drop = document.elementFromPoint(e.clientX, e.clientY)?.closest('.chm-sq');
          const index = drop ? Array.from(boardEl.children).indexOf(drop) : -1;
          if (index < 0) return;
          // Resolve the destination before selection re-renders the grid.
          this.onSquareClick(r, c);
          const vrTo=Math.floor(index/8),vcTo=index%8;
          this.onSquareClick(chess3D.flipped?7-vrTo:vrTo,chess3D.flipped?7-vcTo:vcTo);
        });
        sq.addEventListener('pointercancel', () => { dragStart = null; suppressClick = true; });
        sq.addEventListener('click', () => {
          if (suppressClick) { suppressClick = false; return; }
          this.onSquareClick(r, c);
        });
        boardEl.appendChild(sq);
      }
    }

    // Turn indicator
    const turnEl = document.getElementById('chm-turn-indicator');
    if (turnEl) {
      const turn=viewing?(shownPly===0?'w':this.history[shownPly-1].color==='w'?'b':'w'):this.turn;
      const colorName=this.humanColor==='w'?'White':'Black';
      const checked=!viewing&&this.isKingInCheck(this.board,turn);
      turnEl.className = 'chm-turn ' + turn + (checked?' is-check':'');
      turnEl.textContent = viewing?`Review · ${turn==='w'?'White':'Black'} to move`:checked?`Check · ${turn===this.humanColor?'your':'Robo-Pawn’s'} king`:this.gameOver?'Game finished':turn===this.humanColor?`You play ${colorName} · Your turn!`:'🤖 Robo-Pawn to move';
    }
    const evalEl = document.getElementById('chm-eval-text');
    if (evalEl) evalEl.textContent = viewing?`Reviewing move ${shownPly} of ${this.history.length}`:this.status;

    const capturedByHuman=this.botColor==='b'?this.capturedB:this.capturedW;
    const capturedByBot=this.humanColor==='b'?this.capturedB:this.capturedW;
    const humanTray=document.getElementById('chm-captured-by-human'),botTray=document.getElementById('chm-captured-by-bot');
    if(humanTray)humanTray.textContent=capturedByHuman.map(p=>PIECE_GLYPHS[p]).join(' ')||'—';
    if(botTray)botTray.textContent=capturedByBot.map(p=>PIECE_GLYPHS[p]).join(' ')||'—';
    const botRating=String(this.botLevel);
    document.getElementById('chm-left-bot-rating').textContent=botRating;
    document.getElementById('chm-right-bot-rating').textContent=botRating;
    const positionLabel=document.getElementById('chm-position-label');
    if(positionLabel)positionLabel.textContent=viewing?`After move ${shownPly}`:this.history.length?`Move ${this.history.length}`:'Start position';
    document.querySelectorAll('[data-move-nav]').forEach(button=>{
      const action=button.dataset.moveNav,current=this.viewPly===null?this.history.length:this.viewPly;
      button.disabled=action==='first'||action==='prev'?current===0:action==='next'?current>=this.history.length:this.history.length===0||current===this.history.length;
    });

    // History
    const histEl = document.getElementById('chm-moves-history');
    if (histEl) {
      if (!this.history.length) {
        histEl.innerHTML = '<span style="color:#71829e">Moves will appear here...</span>';
      } else {
        histEl.innerHTML = '';
        for (let i = 0; i < this.history.length; i++) {
          const moveNum=Math.floor(i/2)+1,isWhite=i%2===0;
          const chip = document.createElement('span');
          chip.className = 'chm-move-chip';
          if(i+1===shownPly)chip.classList.add('current');
          chip.textContent = `${isWhite?`${moveNum}.`:`${moveNum}…`} ${this.history[i].move}`;
          chip.setAttribute('role','button');chip.tabIndex=0;chip.setAttribute('aria-label',`Review move ${i+1}: ${this.history[i].move}`);
          chip.addEventListener('click',()=>this.navigateMoves(i===this.history.length-1?'last':i+1));
          chip.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();this.navigateMoves(i+1);}});
          histEl.appendChild(chip);
        }
        const activeChip=histEl.querySelector('.current');
        if(activeChip)activeChip.scrollIntoView({block:'nearest'});
      }
    }
    if(!viewing)this.renderedPly=this.history.length;
    renderChess3D(this);
  },

  onSquareClick(r, c) {
    if (this.gameOver || this.viewPly!==null || this.turn !== this.humanColor || this.isThinking) return;
    const p = this.board[r][c];

    if (this.selectedSquare) {
      const [sr, sc] = this.selectedSquare;
      const matchedMove = this.legalMoves.find(m => m.to[0] === r && m.to[1] === c);
      if (matchedMove) {
        this.makeMove(sr, sc, r, c);
        return;
      }
    }

    if (p && p[0] === this.humanColor) {
      this.selectedSquare = [r, c];
      const allLegal = this.getLegalMoves(this.humanColor);
      this.legalMoves = allLegal.filter(m => m.from[0] === r && m.from[1] === c);
      this.render();
    } else {
      this.selectedSquare = null;
      this.legalMoves = [];
      this.render();
    }
  }
};

/* ========================================================================
   VIHAAN AVATAR MOVEMENT, STAIRS NAVIGATION & WAYPOINTS (SALLY UX LEAD)
   ======================================================================== */
const STAIR_FLOOR_BOUNDS = { minX: -11.02, maxX: 0.24, minZ: -2.90, maxZ: -0.25 };
function onStairs(x, z) {
  if (x >= -10.8 && x <= -8.4 && z >= Z0 && z <= Z1) return true;
  return x > -8.4 && x <= 0.032 && z >= -2.635 && z <= -0.515;
}
function getWalkHeight(x, z) {
  if (onStairs(x, z)) {
    if (x < -8.4) return STEP_TOP(13);
    // Include the real 32mm tread overhang; never interpolate through a riser.
    return STEP_TOP(Math.max(0, Math.min(13, Math.floor((-x + 0.032) / RUN))));
  }
  return z <= -3.3 && x >= 0.2 && x <= 2.8 ? 0.02 : 0;
}
/* Upper-level floors (Dec 29, 2026): the gallery along the shelves
   and the mezzanine deck. Consulted ONLY while Vihaan is up there
   (vihaanState.onUpper) - the ground floor keeps using getWalkHeight,
   so the rooms under the deck behave exactly as before.
   Returns -1 where there is no upper floor. */
function upperHeight(x, z) {
  if (onStairs(x, z)) return getWalkHeight(x, z);
  if (x >= -10.6 && x <= -1.55 && z >= -3.36 && z <= -2.68) return 3.87; // the gallery
  if (x >= -1.55 && x <= 13.65 && z >= -5.90 && z <= -1.50) return 3.95; // the mezzanine deck
  if (x > 0.03 && x < 0.65 && z > -2.05 && z < -1.10) return 0;          // stair-foot exit apron
  return -1;
}
function groundHeightAt(v, x, z) {
  if (v.onUpper) { const uh = upperHeight(x, z); if (uh >= 0) return uh; }
  return getWalkHeight(x, z);
}
function resetMovement(clearQueue = true) {
  for (const k of Object.keys(vihaanState.keys)) vihaanState.keys[k] = false;
  if(typeof ahaanState!=='undefined')for(const k of Object.keys(ahaanState.keys)) ahaanState.keys[k]=false;
  if (clearQueue) vihaanState.queue = [];
  vihaanState.velocity = 0; vihaanState.isWalking = false;
  vihaanState.flightRiseHeld = false;
  if(typeof ahaanState!=='undefined') ahaanState.flightRiseHeld = false;
}
function guardedPositionFor(v, x, z) {
  if (v === vihaanState && v.onUpper) {
    // Upstairs he stays upstairs: only the gallery, the deck, the
    // flight and the exit apron are floor up there (Dec 29, 2026).
    return upperHeight(x, z) >= 0 ? { x, z } : { x: v.x, z: v.z };
  }
  if (onStairs(v.x, v.z) && v.x < -0.12) {
    x = Math.max(-10.6, x); z = Math.max(-2.42, Math.min(-0.73, z));
  } else if (!onStairs(v.x, v.z) && x < -0.12 && x > STAIR_FLOOR_BOUNDS.minX && z > STAIR_FLOOR_BOUNDS.minZ && z < STAIR_FLOOR_BOUNDS.maxZ) {
    return { x: v.x, z: v.z }; // Leave a whole-shoe margin at the sides and landing back.
  }
  // Aquarium (Dec 29, 2026): the tank owns the back of the tatami bay -
  // walkers stay on the floor in front of its glass.
  if (x > 3.28 && x < 7.97 && z < -3.34) z = -3.34;
  return { x: Math.max(-14, Math.min(12, x)), z: Math.max(-8, Math.min(8, z)) };
}
function guardedPosition(x,z){return guardedPositionFor(vihaanState,x,z);}
function footDestination(side, lead = 0) {
  const v = vihaanState;
  const travelYaw = lead && (v.moveDX || v.moveDZ) ? Math.atan2(-v.moveDZ, v.moveDX) : v.yaw;
  const c = Math.cos(travelYaw), sn = Math.sin(travelYaw);
  const lat = 0.1132 * personGroup.scale.y; // feet under the hips, at any scale
  let x = v.x + c * lead + sn * side * lat;
  let z = v.z - sn * lead + c * side * lat;
  const bodyOnFlight = onStairs(v.x, v.z);
  const enteringBottom = v.x >= -0.12 && x < 0.23 && x > -0.6 && z > -2.42 && z < -0.73;
  if (!bodyOnFlight && v.x < -0.12) {
    // Side approaches stay on the floor, even if a forward swing would reach
    // a high tread. Only the open bottom permits a floor-to-stair footfall.
    if (v.x < -10.8 && v.z >= Z0 && v.z <= Z1) x = Math.min(x, -11.02);
    else if (v.z >= Z1) z = Math.max(z, -0.25);
    else if (v.z <= Z0) z = Math.min(z, -2.90);
  }
  if (bodyOnFlight || enteringBottom) {
    z = Math.max(-2.43, Math.min(-0.72, z));
    x = Math.max(-10.55, x);
    if (x < 0.23 && x > -8.4) {
      const i = Math.max(0, Math.min(13, Math.floor((-x + 0.032) / RUN)));
      x = -(i + 0.5) * RUN; // Entire shoe fits the tread, including its toe.
    }
  }
  return new THREE.Vector3(x, groundHeightAt(vihaanState, x, z), z);
}
function poseWalkingLeg(foot, ankleWorld=foot.position, group=personGroup, playerState=vihaanState) {
  const hip = new THREE.Vector3(0.04, 0.02, foot.side * 0.105);
  const ankle = group.worldToLocal(ankleWorld.clone().add(new THREE.Vector3(0, 0.105 * group.scale.y, 0)));
  const delta = ankle.clone().sub(hip), distance = delta.length();
  foot.ankleReach = distance;
  const direction = delta.clone().normalize();
  const bend = new THREE.Vector3(1, 0, 0).addScaledVector(direction, -direction.x).normalize();
  const knee = hip.clone().addScaledVector(direction, distance / 2).addScaledVector(bend, Math.sqrt(Math.max(0.001, 0.33 ** 2 - (distance / 2) ** 2)));
  for (const [mesh, start, end] of [[foot.thigh, hip, knee], [foot.shin, knee, ankle]]) {
    const d = end.clone().sub(start);
    mesh.position.copy(start).add(end).multiplyScalar(0.5);
    mesh.scale.y = d.length(); mesh.quaternion.setFromUnitVectors(UP, d.normalize());
  }
  foot.joint.position.copy(knee);
  // A planted shoe keeps its world heading while the torso turns above it.
  const shoeYaw = (foot.yaw ?? playerState.yaw) - playerState.yaw;
  foot.shoe.rotation.y = shoeYaw;
  foot.shoe.position.copy(ankle).add(new THREE.Vector3(0.04 * Math.cos(shoeYaw), -0.038, -0.04 * Math.sin(shoeYaw)));
}
function updateFeet(dt, moved) {
  const v = vihaanState, feet = vihaanRig.feet;
  for (const f of feet) if (!f.position) { f.position = footDestination(f.side); f.yaw = v.yaw; }
  v.nextFoot ??= 0;
  const scale = personGroup.scale.y;
  const step = 0.30 * scale;
  const moving = moved > 0.0001;
  const plantLead = 0.04 * scale + step / 2;
  if (!moving) v.stepCarry = 0;
  // Only one foot swings at a time. Stance feet stay fixed in world coordinates.
  if (!feet.some(f => f.swing)) {
    let chosen = v.nextFoot;
    if (moved <= 0.0001) {
      // At rest settle the less centered foot first, even if its partner is
      // already home. Alternation alone can otherwise strand a trailing foot.
      const offsets = feet.map(f => f.position.distanceTo(footDestination(f.side)) +
        0.2 * Math.abs(Math.atan2(Math.sin(v.yaw - f.yaw), Math.cos(v.yaw - f.yaw))));
      chosen = offsets[1] > offsets[0] ? 1 : 0;
    }
    const f = feet[chosen];
    // At touchdown the hip should be halfway between the two plants.
    // Account for travel already made this frame and past the last plant.
    const elapsed = moved + (v.stepCarry || 0);
    const lead = plantLead + step - elapsed;
    let target = footDestination(f.side, moving ? lead : 0);
    const level = moving && !onStairs(v.x, v.z) && !onStairs(target.x, target.z)
      && target.y === f.position.y && target.y === groundHeightAt(v, v.x, v.z);
    if (moving && !level) target = footDestination(f.side, 0.23);
    const trailing = Math.hypot(f.position.x - target.x, f.position.z - target.z);
    const yawDifference = Math.abs(Math.atan2(Math.sin(v.yaw - f.yaw), Math.cos(v.yaw - f.yaw)));
    if (!v.isSitting && (trailing > (moved > 0.0001 ? 0.26 : 0.06) || (moved <= 0.0001 && yawDifference > 0.12))) {
      const height = Math.max(f.position.y, target.y, getWalkHeight(v.x, v.z));
      f.yaw = moved > 0.0001 && (v.moveDX || v.moveDZ) ? Math.atan2(-v.moveDZ, v.moveDX) : v.yaw;
      f.swing = { from: f.position.clone(), to: target, t: 0, height, duration: onStairs(v.x, v.z) ? 0.32 : 0.22 };
      if (level) {
        f.swing.step = step;
        f.swing.distance = v.stepCarry || 0;
      }
      v.stepCarry = 0;
      v.nextFoot = 1 - chosen;
    }
  }
  for (const f of feet) if (f.swing) {
    const sw = f.swing;
    if (sw.step) {
      // Distance drives the swing. Finish a stopped step without waiting for input.
      const previous = THREE.MathUtils.smoothstep(sw.t, 0, 1);
      sw.distance += moving ? moved : dt * sw.step / sw.duration;
      sw.t = Math.min(1, sw.distance / sw.step);
      // Steer only the airborne shoe on turns and shorten the reach on stops.
      const landing = footDestination(f.side, moving ? plantLead + sw.step - sw.distance : 0);
      if (sw.t < 0.8 && landing.y === sw.from.y && !onStairs(landing.x, landing.z)) sw.to = landing;
      const progress = THREE.MathUtils.smoothstep(sw.t, 0, 1);
      f.position.lerp(sw.to, previous < 1 ? (progress - previous) / (1 - previous) : 1);
      f.position.y = sw.from.y + 0.075 * scale * Math.sin(Math.PI * sw.t) ** 2;
      if (sw.t === 1) {
        v.stepCarry = moving ? sw.distance - sw.step : 0;
        f.position.copy(sw.to);
        f.swing = null;
      }
      continue;
    }
    sw.t = Math.min(1, sw.t + dt / sw.duration);
    // Lift vertically before crossing a riser, then lower onto the target tread.
    const travel = THREE.MathUtils.smoothstep(sw.t, 0.22, 0.78);
    f.position.lerpVectors(sw.from, sw.to, travel);
    const clearance = sw.height + 0.10;
    f.position.y = sw.t < 0.22 ? THREE.MathUtils.lerp(sw.from.y, clearance, THREE.MathUtils.smoothstep(sw.t, 0, 0.22)) : sw.t > 0.78 ? THREE.MathUtils.lerp(clearance, sw.to.y, THREE.MathUtils.smoothstep(sw.t, 0.78, 1)) : clearance;
    if (sw.t === 1) { f.position.copy(sw.to); f.swing = null; }
  }
  const support = Math.max(...feet.map(f => f.swing ? THREE.MathUtils.lerp(f.swing.from.y, f.swing.to.y, THREE.MathUtils.smoothstep(f.swing.t, 0, 0.7)) : f.position.y));
  // Choose the highest comfortable pelvis reachable by BOTH actual ankles.
  // A lower planted stair foot limits elevation until the body moves above it;
  // on a level landing both legs extend naturally rather than holding a squat.
  let reachableY = Infinity;
  for (const f of feet) {
    const hipX = v.x + Math.cos(v.yaw) * 0.04 * scale + Math.sin(v.yaw) * f.side * 0.105 * scale;
    const hipZ = v.z - Math.sin(v.yaw) * 0.04 * scale + Math.cos(v.yaw) * f.side * 0.105 * scale;
    const horizontal = Math.hypot(hipX - f.position.x, hipZ - f.position.z);
    const vertical = Math.sqrt(Math.max(0.01, (0.65 * scale) ** 2 - horizontal ** 2));
    reachableY = Math.min(reachableY, f.position.y + 0.105 * scale + vertical - 0.02 * scale);
  }
  const idealY = Math.min(support + 0.7075 * scale, reachableY);
  v.standY = v.standY == null ? idealY : Math.min(reachableY, THREE.MathUtils.damp(v.standY, idealY, 16, dt));
  // Gentle kid bob, locked to the feet: the pelvis rises a touch as the
  // feet pass each other and settles again at each plant. Small, even,
  // and driven by the steps themselves - never a free-running wobble.
  let bobY = 0;
  const swing = feet.find(f => f.swing)?.swing;
  if (swing) bobY = 0.018 * scale * Math.sin(Math.PI * swing.t) ** 2;
  const standY = Math.min(reachableY, v.standY + bobY);
  const sitY = v.seat === 'table' ? 0.095 : (v.seat === 'quad' || v.seat === 'skateboard' ? getWalkHeight(v.x, v.z) + 0.73 : BASE + 0.015);
  vihaanRig.sitProgress = THREE.MathUtils.damp(vihaanRig.sitProgress, v.isSitting ? 1 : 0, 12, dt);
  const sp = vihaanRig.sitProgress;
  v.y = THREE.MathUtils.lerp(standY, sitY, sp);
  personGroup.position.set(v.x, v.y, v.z); personGroup.rotation.y = v.yaw;
  personGroup.updateMatrixWorld(true);
  for (const f of feet) {
    f.sitting.visible = sp >= 0.5; f.walking.visible = sp < 0.5;
    poseWalkingLeg(f);
  }
}

function showGroundReticle(x, y, z) {
  if (!groundTargetMarker) return;
  groundTargetMarker.position.set(x, y + 0.02, z);
  groundTargetMarker.material.opacity = 0.9;
  groundTargetMarker.visible = true;
}

// Route ground segments around the flight's footprint, using its open bottom.
function floorRoute(from, to, queue) {
  let enter = 0, exit = 1;
  for (const [start, end, min, max] of [[from.x,to.x,STAIR_FLOOR_BOUNDS.minX,STAIR_FLOOR_BOUNDS.maxX],[from.z,to.z,STAIR_FLOOR_BOUNDS.minZ,STAIR_FLOOR_BOUNDS.maxZ]]) {
    const delta = end - start;
    if (Math.abs(delta) < 0.00001) { if (start < min || start > max) { enter = 2; break; } }
    else { const t1=(min-start)/delta,t2=(max-start)/delta; enter=Math.max(enter,Math.min(t1,t2));exit=Math.min(exit,Math.max(t1,t2)); }
  }
  if (enter <= exit && enter <= 1 && exit >= 0) {
    // First clear the side before moving across the front of the stairs.
    const outsideZ = from.z < -1.57 ? Math.min(from.z,STAIR_FLOOR_BOUNDS.minZ) : Math.max(from.z,STAIR_FLOOR_BOUNDS.maxZ);
    if (from.x < 0.42) {
      if (outsideZ !== from.z) queue.push({x:from.x,z:outsideZ});
      queue.push({x:0.42,z:outsideZ});
    }
    const targetSideZ = to.x < STAIR_FLOOR_BOUNDS.maxX && to.z >= STAIR_FLOOR_BOUNDS.minZ && to.z <= STAIR_FLOOR_BOUNDS.maxZ
      ? (outsideZ < -1.57 ? STAIR_FLOOR_BOUNDS.minZ : STAIR_FLOOR_BOUNDS.maxZ) : to.z;
    queue.push({x:0.42,z:targetSideZ});
    if (targetSideZ !== to.z) queue.push({x:to.x,z:targetSideZ});
  }
}
function walkVihaanTo(targetX, targetZ, onReach) {
  if (trophyDialog.open) return;
  resetMovement();
  const v = vihaanState;
  targetX = Math.max(-14,Math.min(12,targetX));
  targetZ = Math.max(-8,Math.min(8,targetZ));
  if (onStairs(targetX, targetZ) && targetX < -0.12) {
    targetX = Math.max(-10.6, targetX);
    targetZ = Math.max(-2.42, Math.min(-0.73, targetZ));
  } else if (!onStairs(targetX, targetZ) && targetX < -0.12 && targetX > -11.02 && targetZ > -2.90 && targetZ < -0.25) {
    if (targetX < -10.8 && targetZ >= Z0 && targetZ <= Z1) targetX = -11.02;
    else targetZ = targetZ > -1.57 ? -0.25 : -2.90;
  }
  if (groundTargetMarker?.visible) showGroundReticle(targetX, getWalkHeight(targetX, targetZ), targetZ);
  v.isSitting = false; v.seat = 'none';
  const fromStair = onStairs(v.x, v.z), toStair = onStairs(targetX, targetZ);
  let from = {x:v.x,z:v.z};
  if (fromStair && !toStair) {
    v.queue.push({ x: -0.18, z: -1.57 }, { x: 0.42, z: -1.57 });
    from = {x:0.42,z:-1.57};
  }
  if (!fromStair && toStair) {
    const entrance = {x:0.42,z:-1.57};
    floorRoute(from,entrance,v.queue);
    v.queue.push(entrance,{x:-0.18,z:-1.57});
  } else if (!toStair) floorRoute(from,{x:targetX,z:targetZ},v.queue);
  v.queue.push({ x: targetX, z: targetZ, onReach });
}

function walkVihaanToStairsTop() {
  walkVihaanTo(-9.2, -1.57, () => {
    vihaanState.yaw = Math.PI / 2;
    playChessSound('win');
  });
}

function walkVihaanToStairsBottom() {
  walkVihaanTo(-0.18, -1.05, () => {
    vihaanState.yaw = -0.28;
    vihaanState.isSitting = true;
    vihaanState.seat = 'stairs';
  });
}

/* Level 2 (Dec 29, 2026, Nishant: "give option to go to second level
   - there is so much space there"): up the stairs he already has, then
   along the new gallery to the big mezzanine deck. ⬇️ GROUND walks him
   back the same way. */
function goLevel2(fx, fz) {
  const v = vihaanState;
  const dest = (typeof fx === 'number') ? { x: fx, z: fz } : { x: 3.2, z: -2.3 };
  if (v.onUpper) { v.queue = [dest]; return; }
  v.queue = [];
  walkVihaanTo(-9.2, -1.57, () => {
    v.onUpper = true;
    v.yaw = Math.PI / 2;
    playChessSound('win');
    v.queue.push({ x: -9.3, z: -2.95 }, { x: -5.0, z: -3.02 }, { x: -1.9, z: -3.02 }, dest);
  });
}
function goGround() {
  const v = vihaanState;
  if (!v.onUpper) { walkVihaanToStairsBottom(); return; }
  v.queue = [{ x: -1.9, z: -3.02 }, { x: -5.0, z: -3.02 }, { x: -9.3, z: -2.6, onReach: () => walkVihaanToStairsBottom() }];
}

function startBoardRun(){
  if(skateboard.sequence!=='idle'&&skateboard.sequence!=='landed')return;
  skateboard.sequence='to-tv';
  walkVihaanTo(TV[0].group.position.x,TV[0].group.position.z+1.0,()=>{
    skateboard.sequence='carried';
    walkVihaanTo(-.18,-1.05,()=>walkVihaanTo(-9.2,-1.57,()=>{skateboard.sequence='stunt';skateboard.sequenceT=0;}));
  });
}

function walkVihaanToChessTable() {
  walkVihaanTo(1.35, -2.8);
  if (trophyDialog.open) return;
  vihaanState.queue.push({ x: 1.35, z: -3.8 });
  vihaanState.queue.push({
    x: 0.73, z: -4.85,
    onReach: () => {
      vihaanState.yaw = 1.32;
      vihaanState.isSitting = true;
      vihaanState.seat = 'table';
      setMode('chess');
    }
  });
}

function updateWorldInteraction(){
  const prompt=document.getElementById('world-interaction');if(!prompt)return;
  if(dogPetTimer>0){prompt.textContent='Good dog!';prompt.dataset.player='none';prompt.hidden=false;return;}
  const v=vihaanState;
  const choices=[
    {d:Math.hypot(v.x-dogGroup.position.x,v.z-dogGroup.position.z),text:'Press Enter to pet the dog.',player:'vihaan'},
    ...(twoPlayerMode?[{d:Math.hypot(ahaanState.x-dogGroup.position.x,ahaanState.z-dogGroup.position.z),text:'Press E to pet the dog.',player:'ahaan'}]:[]),
    {d:Math.hypot(v.x-quad.group.position.x,v.z-quad.group.position.z),text:quad.riding?'Press Enter to hop off the quad.':'Press Enter to ride the quad.',player:'vihaan'},
    {d:Math.hypot(v.x-skateboard.group.position.x,v.z-skateboard.group.position.z),text:skateboard.riding?'Press Enter to hop off the skateboard.':'Press Enter to ride the skateboard.',player:'vihaan'},
    ...[-11.4+(10+.5)*.815,-11.4+(11+.5)*.815].map(x=>({d:Math.hypot(v.x-x,v.z+3.63),text:'Press Enter to explore a trophy.',player:'vihaan'}))
  ].sort((a,b)=>a.d-b.d);
  const active=choices.find(choice=>choice.d<1.2);
  prompt.hidden=!active;
  if(active){prompt.textContent=active.text;prompt.dataset.player=active.player;}
}

function interactNearVihaan(){
  if(quad.riding){quad.riding=false;vihaanState.isSitting=false;vihaanState.seat='none';vihaanState.standY=null;updateQuadPose(quad.parked.x,quad.parked.z,0);return true;}
  if(skateboard.riding){skateboard.riding=false;skateboard.grinding=false;vihaanState.isSitting=false;vihaanState.seat='none';vihaanState.standY=null;updateSkateboardPose(vihaanState.x,vihaanState.z,vihaanState.yaw,false);return true;}
  const v=vihaanState;
  if(Math.hypot(v.x-dogGroup.position.x,v.z-dogGroup.position.z)<1.2){petDog();return true;}
  const awards=[-11.4+(10+.5)*.815,-11.4+(11+.5)*.815].map((x,i)=>({x,z:-3.63,i}));
  const trophy=awards.map(a=>({...a,d:Math.hypot(v.x-a.x,v.z-a.z)})).sort((a,b)=>a.d-b.d)[0];
  if(trophy.d<1.25){setMode('trophy',trophy.i);openTrophy(trophy.i);return true;}
  if(Math.hypot(v.x-quad.group.position.x,v.z-quad.group.position.z)<1.15){
    quad.riding=true;v.queue=[];v.x=quad.group.position.x;v.z=quad.group.position.z;v.keys={left:false,right:false,up:false,down:false};v.isSitting=true;v.seat='quad';v.sitProgress=1;v.standY=null;updateQuadPose(v.x,v.z,v.yaw);return true;
  }
  if(Math.hypot(v.x-skateboard.group.position.x,v.z-skateboard.group.position.z)<1.15){
    skateboard.riding=true;skateboard.grinding=false;v.queue=[];v.x=skateboard.group.position.x;v.z=skateboard.group.position.z;v.keys={left:false,right:false,up:false,down:false};v.isSitting=true;v.seat='skateboard';v.sitProgress=1;v.standY=null;updateSkateboardPose(v.x,v.z,v.yaw,false);return true;
  }
  return false;
}

function interactNearAhaan(){
  if(!twoPlayerMode)return false;
  if(Math.hypot(ahaanState.x-dogGroup.position.x,ahaanState.z-dogGroup.position.z)<1.2){petDog('ahaan');return true;}
  return false;
}

function setTwoPlayerMode(enabled){
  if(enabled&&!twoPlayerMode)resetMovement();
  twoPlayerMode=!!enabled;
  state.camFrom.copy(camera.position);state.lookFrom.copy(state.lookCur);state.transT=0;
  const button=document.getElementById('aab-two-player');
  if(button){button.setAttribute('aria-pressed',String(twoPlayerMode));button.textContent=twoPlayerMode?'👬 Play together: On':'👬 Play together';button.classList.toggle('active',twoPlayerMode);}
  vihaanNameLabel.visible=twoPlayerMode; ahaanGroup.visible=twoPlayerMode; ahaanNameLabel.visible=twoPlayerMode;
  ahaanQuad.group.visible=twoPlayerMode;
  document.getElementById('btn-flight-ahaan').hidden=!twoPlayerMode;
  if(twoPlayerMode){
    ahaanState.x=Math.max(-10.4,Math.min(11.4,vihaanState.x+1.45));
    ahaanState.z=vihaanState.z+0.05;
    ahaanState.y=getWalkHeight(ahaanState.x,ahaanState.z)+BASE+0.015;
    ahaanState.yaw=-0.28; ahaanState.velocity=0;
    ahaanGroup.position.set(ahaanState.x,ahaanState.y,ahaanState.z); ahaanGroup.rotation.y=ahaanState.yaw;
    updateAhaanQuadPose(ahaanState.x,ahaanState.z,ahaanState.yaw);
    for(const foot of ahaanRig.feet){foot.sitting.visible=true;foot.walking.visible=false;foot.sitting.rotation.z=0;}
  }else{
    for(const key of Object.keys(ahaanState.keys)) ahaanState.keys[key]=false;
    ahaanState.velocity=0;petReachTimer.ahaan=0; resetMovement();
    quad.riding=false; skateboard.riding=false; skateboard.grinding=false;
    vihaanState.seat='none';vihaanState.isSitting=false;vihaanState.standY=null;
    quad.group.visible=true;updateQuadPose(quad.parked.x,quad.parked.z,0);
    skateboard.riding=false;skateboard.grinding=false;skateboard.sequence='idle';skateboard.group.visible=true;
    if(TV[0]){skateboard.parked={x:TV[0].group.position.x,y:TV[0].group.position.y+TV[0].h/2+.01,z:TV[0].group.position.z};skateboard.group.position.set(skateboard.parked.x,skateboard.parked.y,skateboard.parked.z);skateboard.group.rotation.set(0,0,0);skateboard.lastPose.set(skateboard.parked.x,0,skateboard.parked.z);}
    else updateSkateboardPose(skateboard.parked.x,skateboard.parked.z,0,false);
  }
  if(state.mode==='home')hintEl.innerHTML=twoPlayerMode?'VIHAAN: Arrows + Enter &nbsp;·&nbsp; AHAAN: WASD + E':'♟️ Play Chess with Bot &nbsp;·&nbsp; WASD / Arrows to Walk &nbsp;·&nbsp; Enter near the quad, skateboard, dog, or trophy';
  updateWorldInteraction();
}

function updateAhaanMovement(dt,t){
  if(!twoPlayerMode||state.mode!=='home'||trophyDialog.open)return;
  const a=ahaanState,keys=a.keys;
  let dx=Number(keys.right)-Number(keys.left),dz=Number(keys.down)-Number(keys.up);
  const distance=Math.hypot(dx,dz),previousX=a.x,previousZ=a.z;
  if(distance>0){dx/=distance;dz/=distance;const targetYaw=Math.atan2(-dz,dx);const turn=Math.atan2(Math.sin(targetYaw-a.yaw),Math.cos(targetYaw-a.yaw));a.yaw+=turn*(1-Math.exp(-12*dt));}
  const desired=distance?1.25:0;
  a.velocity=THREE.MathUtils.damp(a.velocity,desired,desired?7:12,dt);
  if(distance){
    const next=guardedPositionFor(a,a.x+dx*a.velocity*dt,a.z+dz*a.velocity*dt);
    const maxGap=4.4,gapX=next.x-vihaanState.x,gapZ=next.z-vihaanState.z,gap=Math.hypot(gapX,gapZ);
    if(gap>maxGap){next.x=vihaanState.x+gapX/gap*maxGap;next.z=vihaanState.z+gapZ/gap*maxGap;}
    const guarded=guardedPositionFor(a,next.x,next.z);next.x=guarded.x;next.z=guarded.z;
    a.x=next.x;a.z=next.z;
  }
  const moved=Math.hypot(a.x-previousX,a.z-previousZ);
  const groundY=getWalkHeight(a.x,a.z)+BASE+0.015;
  const ceilingAltitude=Math.max(0,7.6-groundY-1.8);
  a.flightAltitude=THREE.MathUtils.damp(a.flightAltitude||0,a.flight ? (a.flightRiseHeld?ceilingAltitude:0.72) : 0,a.flightRiseHeld?2.1:(a.flight?3:1.2),dt);
  if(a.flight)a.flightAltitude=Math.min(a.flightAltitude,ceilingAltitude);
  const flightAhaanButton=document.getElementById('btn-flight-ahaan');if(flightAhaanButton){flightAhaanButton.setAttribute('aria-pressed',String(!!a.flight));flightAhaanButton.textContent=`🚀 AHAAN FLIGHT: ${a.flight?'ON':'OFF'}`;flightAhaanButton.classList.toggle('active',!!a.flight);}
  document.getElementById('btn-rise-ahaan').hidden=innerWidth>860||!twoPlayerMode||!a.flight;
  const airborne=a.flight||a.flightAltitude>.035;
  a.walkT+=airborne?0:moved*9;a.y=groundY+(airborne?a.flightAltitude:Math.min(.045,moved*0.18));
  updateAhaanQuadPose(a.x,a.z,a.yaw);
  animateJetpackFlames(ahaanJetpack,a.flight,a.flightRiseHeld,t);
  ahaanGroup.position.set(a.x,a.y,a.z);ahaanGroup.rotation.y=a.yaw;
  ahaanGroup.updateMatrixWorld(true);
  const gait=!airborne&&moved>0.0001?Math.sin(a.walkT):0;
  for(const foot of ahaanRig.feet){foot.sitting.visible=!airborne;foot.walking.visible=airborne;if(airborne)poseWalkingLeg(foot,ahaanGroup.localToWorld(V3(-.13,-.52,foot.side*.105)),ahaanGroup,a);else foot.sitting.rotation.z=gait*.24*(foot.side<0?1:-1);}
  ahaanRig.torso.rotation.z=-.05+Math.abs(gait)*.025;
  petReachTimer.ahaan=Math.max(0,petReachTimer.ahaan-dt);
  ahaanRig.rightArm.rotation.z=THREE.MathUtils.damp(ahaanRig.rightArm.rotation.z,petReachTimer.ahaan>0?-1.05:-.68+gait*.10,12,dt);
  ahaanRig.leftArm.rotation.z=THREE.MathUtils.damp(ahaanRig.leftArm.rotation.z,petReachTimer.ahaan>0?-.35:-.68-gait*.10,12,dt);
}

function updateVihaanMovement(dt, t) {
  dt = Math.min(0.05, Math.max(0, dt));
  const v = vihaanState, keys = v.keys;
  let dx = 0, dz = 0, target = null;
  const enabled = state.mode === 'home' && !trophyDialog.open;
  if (enabled) {
    dx = Number(keys.right) - Number(keys.left); dz = Number(keys.down) - Number(keys.up);
    const riding = quad.riding || skateboard.riding;
    if (dx || dz) { v.queue = []; if (!riding) { v.isSitting = false; v.seat = 'none'; } }
    else if (v.queue.length) { target = v.queue[0]; dx = target.x - v.x; dz = target.z - v.z; }
  }
  const distance = Math.hypot(dx, dz), previousX = v.x, previousZ = v.z;
  const riding = quad.riding || skateboard.riding;
  const maxSpeed = quad.riding ? (onStairs(v.x,v.z) ? 2.1 : 2.8) : skateboard.riding ? (skateboard.grinding ? 2.2 : 1.75) : (onStairs(v.x, v.z) ? 1.15 : Math.min(v.speed, 1.35)) * (personGroup.scale.y / 1.06);
  const directionYaw = distance > 0.001 ? Math.atan2(-dz, dx) : v.yaw;
  const alignment = distance > 0.001 ? Math.max(0, Math.cos(directionYaw - v.yaw)) : 1;
  const wanted = distance > 0.001 ? (target ? Math.min(maxSpeed, Math.sqrt(6 * distance)) : maxSpeed) : 0;
  v.velocity = THREE.MathUtils.damp(v.velocity || 0, wanted * alignment, wanted ? 7 : 12, dt);
  if (distance > 0.001 && enabled) {
    v.moveDX = dx / distance; v.moveDZ = dz / distance;
    const yaw = Math.atan2(-dz, dx), difference = Math.atan2(Math.sin(yaw - v.yaw), Math.cos(yaw - v.yaw));
    // The old 12/s ease let the character visibly crab for the first quarter
    // second of a turn. Faster facing keeps the body over its actual path.
    v.yaw += difference * (1 - Math.exp(-30 * dt));
  }
  let travel = v.velocity * dt * alignment;
  if (target) travel = Math.min(travel, distance);
  if (enabled && travel > 0.00001 && (!v.isSitting || riding)) {
    let next;
    if (skateboard.riding && skateboard.grinding) {
      const nextX=Math.min(.05,Math.max(-8.45,v.x+(v.moveDX||0)*travel));
      next=new THREE.Vector3(nextX,getWalkHeight(nextX,-.47),-.47);
    } else if (riding) {
      let nx = Math.max(-10.55,Math.min(11.8,v.x+(v.moveDX||0)*travel));
      let nz = Math.max(-7.5,Math.min(7.5,v.z+(v.moveDZ||0)*travel));
      const boardEnteringRail = skateboard.riding && !skateboard.grinding && (onStairs(nx,nz)||onStairs(v.x,v.z)) && nx > -8.45 && nx < -0.04 && v.moveDX > 0.15 && v.z >= -0.82 && v.z <= -0.28;
      if (boardEnteringRail) { skateboard.grinding=true; nz=-.47; }
      else if ((onStairs(nx,nz) || onStairs(v.x,v.z)) && nx > -8.7 && nx < 0.42) nz=Math.max(-2.38,Math.min(-.76,nz));
      else if (!onStairs(nx,nz) && nx<-.12 && nz> -2.90 && nz<-.25) nz=nz> -1.57?-.25:-2.90;
      next=new THREE.Vector3(nx,getWalkHeight(nx,nz),nz);
    } else next = guardedPosition(v.x + (v.moveDX || 0) * travel, v.z + (v.moveDZ || 0) * travel);
    if(twoPlayerMode){
      const maxGap=4.4,gapX=next.x-ahaanState.x,gapZ=next.z-ahaanState.z,gap=Math.hypot(gapX,gapZ);
      if(gap>maxGap){next.x=ahaanState.x+gapX/gap*maxGap;next.z=ahaanState.z+gapZ/gap*maxGap;}
      if(!riding){const guarded=guardedPositionFor(v,next.x,next.z);next.x=guarded.x;next.z=guarded.z;}
    }
    // The pelvis cannot outrun the planted support foot, including turns.
    // Continue the swing while briefly slowing the body if a sharp route change
    // would exceed anatomical reach; the next footfall releases the constraint.
    let allowed = 1;
    for (const f of (riding||v.flight||(v.flightAltitude||0)>.035) ? [] : vihaanRig.feet) {
      if (!f.position || f.swing) continue;
      const reach = Math.hypot(next.x - f.position.x, next.z - f.position.z);
      const limit = onStairs(v.x, v.z) ? 0.52 : 0.45;
      if (reach > limit) {
        let low = 0, high = allowed;
        for (let i = 0; i < 10; i++) {
          const fraction = (low + high) / 2;
          const x = THREE.MathUtils.lerp(v.x, next.x, fraction), z = THREE.MathUtils.lerp(v.z, next.z, fraction);
          if (Math.hypot(x - f.position.x, z - f.position.z) <= limit) low = fraction; else high = fraction;
        }
        allowed = low;
      }
    }
    v.x = THREE.MathUtils.lerp(v.x, next.x, allowed); v.z = THREE.MathUtils.lerp(v.z, next.z, allowed);
  }
  if (target && Math.hypot(target.x - v.x, target.z - v.z) < 0.008) {
    v.x = target.x; v.z = target.z; v.queue.shift();
    if (target.onReach) target.onReach();
    if (!v.queue.length) v.velocity = 0;
  }
  const moved = Math.hypot(v.x - previousX, v.z - previousZ);
  v.isWalking = !riding && moved > 0.0001 && !v.flight; v.walkT += v.flight?0:moved * 9;
  if (v.z < -2.6 && v.x > 0.4 && v.x < 2.4) slider.want = 1;
  if(dogPetTimer>0){const elapsed=1.6-dogPetTimer;dogPetTimer=Math.max(0,dogPetTimer-dt);dogGroup.position.y=Math.abs(Math.sin(elapsed*8))*0.09;dogTail.rotation.z=Math.sin(elapsed*14)*.62;}
  else{dogGroup.position.y=0;dogTail.rotation.z=0;}
  petReachTimer.vihaan=Math.max(0,petReachTimer.vihaan-dt);
  updateWorldInteraction();
  updateAhaanMovement(dt,t);
  document.getElementById('btn-rise-vihaan').hidden=innerWidth>860||!v.flight;
  if(v.flight||ahaanState.flight){hintEl.innerHTML=twoPlayerMode?'Hold Space / ↑ VIHAAN · Hold R / ↑ AHAAN · Shift/Q toggles · arrows/WASD steer':innerWidth<=860?'Hold ↑ to fly higher · Shift toggles flight · arrows steer':'Hold Space to fly higher · Shift toggles flight · arrows steer';hintEl.classList.add('show','jetpack-hint');}
  else{hintEl.classList.remove('jetpack-hint');hintEl.innerHTML=twoPlayerMode?'VIHAAN: Arrows + Enter &nbsp;·&nbsp; AHAAN: WASD + E':'♟️ Play Chess with Bot &nbsp;·&nbsp; WASD / Arrows to Walk &nbsp;·&nbsp; Enter near the quad, skateboard, dog, or trophy';}
  const vGroundY=groundHeightAt(v,v.x,v.z)+(quad.riding?.73:skateboard.riding?.34:BASE+0.015);
  if (v.onUpper) { const uh = upperHeight(v.x, v.z); if (uh >= 0 && uh < 0.5) v.onUpper = false; } // back at the flight's foot (or the exit apron) he is a ground-floor kid again
  const vCeilingAltitude=Math.max(0,7.6-vGroundY-1.8);
  v.flightAltitude=THREE.MathUtils.damp(v.flightAltitude||0,v.flight?(v.flightRiseHeld?vCeilingAltitude:0.72):0,v.flightRiseHeld?2.1:(v.flight?3:1.2),dt);
  if(v.flight)v.flightAltitude=Math.min(v.flightAltitude,vCeilingAltitude);
  const airborne=v.flight||v.flightAltitude>.035;
  if(broom.landing&&!v.flight&&(v.flightAltitude||0)<=0.035){broom.landing=false;broom.group.visible=false;vihaanJetpack.visible=true;}
  if(v.wasFlying&&!airborne){for(const f of vihaanRig.feet){f.position=null;f.swing=null;f.standY=null;}v.standY=null;}
  if (!trophyDialog.open && !riding && !airborne) updateFeet(dt, moved);
  if(skateboard.sequence==='carried'){
    personGroup.updateMatrixWorld(true);const hand=personGroup.localToWorld(V3(.28,.35,-.28));skateboard.group.position.copy(hand);skateboard.group.rotation.set(.15,v.yaw,.3);skateboard.group.visible=true;skateboard.lastPose.set(hand.x,0,hand.z);
  }else if(skateboard.sequence==='stunt'){
    skateboard.sequenceT+=dt;personGroup.updateMatrixWorld(true);const stunt=personGroup.localToWorld(V3(.42,.8,-.22));skateboard.group.position.copy(stunt);skateboard.group.rotation.set(0,v.yaw,Math.sin(skateboard.sequenceT*9)*.45);skateboard.lastPose.set(stunt.x,0,stunt.z);
    vihaanRig.rightArm.rotation.z=THREE.MathUtils.damp(vihaanRig.rightArm.rotation.z,-2.2,12,dt);
    if(skateboard.sequenceT>1.25){skateboard.sequence='grinding';skateboard.riding=true;skateboard.grinding=false;v.x=-8.5;v.z=-.47;skateboard.lastPose.set(v.x,0,v.z);v.keys.right=true;v.keys.left=v.keys.up=v.keys.down=false;v.isSitting=true;v.seat='skateboard';v.velocity=1.5;updateSkateboardPose(v.x,v.z,v.yaw,false);}
  }else if(skateboard.sequence==='grinding'&&skateboard.riding&&!skateboard.grinding&&v.x>-.02){skateboard.sequence='landed';skateboard.riding=false;v.keys.right=false;v.isSitting=false;v.seat='none';skateboard.parked={x:v.x,z:v.z};}
  const flightVihaanButton=document.getElementById('btn-flight-vihaan');if(flightVihaanButton){flightVihaanButton.setAttribute('aria-pressed',String(!!v.flight));flightVihaanButton.textContent=`🚀 VIHAAN FLIGHT: ${v.flight?'ON':'OFF'}`;flightVihaanButton.classList.toggle('active',!!v.flight);}
  const broomButton=document.getElementById('btn-broom');if(broomButton){broomButton.setAttribute('aria-pressed',String(broom.on));broomButton.textContent=`🧹 BROOM: ${broom.on?'ON':'OFF'}`;broomButton.classList.toggle('active',broom.on);}
  if(airborne&&!riding){const onBroom=broom.on||broom.landing;vihaanRig.sitProgress=onBroom?1:0;vihaanRig.phone.visible=false;personGroup.rotation.y=v.yaw;personGroup.updateMatrixWorld(true);for(const f of vihaanRig.feet){if(onBroom){f.sitting.visible=true;f.walking.visible=false;f.sitting.rotation.z=0;}else{f.sitting.visible=false;f.walking.visible=true;poseWalkingLeg(f,personGroup.localToWorld(V3(-.13,-.52,f.side*.105)),personGroup,v);}}}
  v.wasFlying=airborne;
  v.isWalking=!airborne&&!riding&&moved>0.0001;
  if(airborne&&!riding){v.y=vGroundY+v.flightAltitude;personGroup.position.set(v.x,v.y,v.z);}
  animateJetpackFlames(vihaanJetpack,v.flight,v.flightRiseHeld,t);
  if (riding) {
    vihaanRig.sitProgress=1; v.y=getWalkHeight(v.x,v.z)+(quad.riding?.73:.34)+(skateboard.grinding?.9:0)+v.flightAltitude;
    personGroup.position.set(v.x,v.y,v.z);personGroup.rotation.y=v.yaw;
    for(const f of vihaanRig.feet){f.sitting.visible=true;f.walking.visible=false;f.sitting.rotation.z=quad.riding?-0.06:0;}
    personGroup.updateMatrixWorld(true);
    if(quad.riding)updateQuadPose(v.x,v.z,v.yaw);
    if(skateboard.riding){updateSkateboardPose(v.x,v.z,v.yaw);if(skateboard.grinding&&v.x>=-.02){skateboard.grinding=false;v.x=.28;v.z=-.47;v.velocity=Math.max(v.velocity,1.1);}}
  }
  const sp = vihaanRig.sitProgress;
  // Arms counter-swing the legs, measured from the feet themselves
  // (Dec 29, 2026): each arm mirrors its own side's foot, fore-aft.
  // The old free-running sine drifted out of phase with the actual
  // footfalls - half the time an arm swung WITH its leg, which read
  // as a limp. Measured from the feet, the swing cannot drift.
  const fwdX = Math.cos(v.yaw), fwdZ = -Math.sin(v.yaw);
  const footRel = (side) => {
    const f = vihaanRig.feet.find(q => q.side === side);
    if (!f || !f.position || airborne || riding) return 0;
    return (f.position.x - v.x) * fwdX + (f.position.z - v.z) * fwdZ;
  };
  for (const [arm, footSide] of [[vihaanRig.leftArm, -1], [vihaanRig.rightArm, 1]]) {
    const petPose=petReachTimer.vihaan>0&&arm===vihaanRig.rightArm?-1.1:null;
    const shotPose=shootFollowThrough>0&&arm===vihaanRig.rightArm?-2.15:null;
    const swing = THREE.MathUtils.clamp(footRel(footSide) * 1.25, -0.32, 0.32);
    arm.rotation.z = THREE.MathUtils.damp(arm.rotation.z, riding ? -0.34 : shotPose??petPose??(1 - sp) * (-0.7 + swing), 12, dt);
  }
  shootFollowThrough=Math.max(0,shootFollowThrough-dt*1.5);
  vihaanRig.phone.visible = sp > 0.5 && !riding;
  vihaanRig.torso.rotation.z = -0.12 * sp;
  updateHomeBallPresentation();
  // (idle head sway removed — Vihaan stands still until he is driven, Dec 29, 2026)

  // 3D Piece slide animations
  for (let i = active3DAnimations.length - 1; i >= 0; i--) {
    const anim = active3DAnimations[i];
    anim.t += dt / anim.dur;
    const p = Math.min(1, anim.t);
    const easeP = p < 0.5 ? 2 * p * p : -1 + (4 - 2 * p) * p;
    anim.mesh.position.x = anim.x0 + (anim.x1 - anim.x0) * easeP;
    anim.mesh.position.z = anim.z0 + (anim.z1 - anim.z0) * easeP;
    anim.mesh.position.y = anim.y0 + Math.sin(p * Math.PI) * anim.arcH;
    if (p >= 1) {
      if (anim.onDone) anim.onDone();
      active3DAnimations.splice(i, 1);
    }
  }

  // Robo-Pawn idle animations: antenna light pulse & head bob
  if (roboAntennaLight) {
    roboAntennaLight.intensity = 0.85; // steady — the idle pulse was removed (Dec 29, 2026)
  }
  if (roboPawnGroup && currentRoboMood === 'thinking') {
    roboPawnGroup.rotation.z = Math.sin(t * 6) * 0.04;
  }

  // Fade ground click marker
  if (groundTargetMarker && groundTargetMarker.visible) {
    groundTargetMarker.material.opacity -= dt * 1.5;
    if (groundTargetMarker.material.opacity <= 0) groundTargetMarker.visible = false;
  }
}

function startChessMatch() {
  const modal = document.getElementById('chess-hud-modal');
  if (modal) modal.hidden = false;
  document.getElementById('canvas-container')?.classList.add('chess-fullscreen');
  chessGame.showColorChoice();
}

function closeChessMatch() {
  const modal = document.getElementById('chess-hud-modal');
  if (modal) modal.hidden = true;
  document.getElementById('canvas-container')?.classList.remove('chess-fullscreen');
  setMode('home');
}

window.startChessMatch = startChessMatch;
window.closeChessMatch = closeChessMatch;
window.walkVihaanToChessTable = walkVihaanToChessTable;
window.walkVihaanToStairsTop = walkVihaanToStairsTop;
window.walkVihaanToStairsBottom = walkVihaanToStairsBottom;
window.walkVihaanTo = walkVihaanTo;


/* ---------- shoji bay, timber frame and noren ---------- */
(function kyoto() {
  const g = new THREE.Group(); scene.add(g);
  const Z = -3.34, SILL = 0.085, HEAD = 2.62;              // paper sits between the track and the kamoi
  const matTrack = std({ map: stepTex, color: 0xd8b98a, roughness: 0.7 });
  const bays = [[-1.62, 0.30], [2.42, 3.42]];              // either side of the doorway
  for (const [x0, x1] of bays) {
    const panels = Math.max(2, Math.round((x1 - x0) / 0.62));
    const pw = (x1 - x0) / panels;
    for (let i = 0; i < panels; i++) {
      const cx = x0 + (i + 0.5) * pw;
      const sh = plane(pw - 0.035, HEAD - SILL, matShoji, cx, (SILL + HEAD) / 2, Z, g);
      sh.castShadow = false;
      // the mullion between panels
      box(0.035, HEAD - SILL, 0.05, matTimber, x0 + i * pw, (SILL + HEAD) / 2, Z + 0.03, g);

    }
    box(x1 - x0 + 0.14, 0.11, 0.12, matTimber, (x0 + x1) / 2, HEAD + 0.055, Z + 0.02, g);   // kamoi
    box(x1 - x0 + 0.14, SILL, 0.16, matTrack, (x0 + x1) / 2, SILL / 2, Z + 0.02, g);        // shikii
    for (const px of [x0, x1]) box(0.13, HEAD + 0.5, 0.13, matTimber, px, (HEAD + 0.5) / 2, Z + 0.03, g);  // hashira
  }
  // nageshi: the rail that ties the posts together across the whole bay
  box(5.4, 0.09, 0.1, matTimber, 0.9, HEAD + 0.42, Z + 0.05, g);
})();

/* ---------- mezzanine slab, railing, hoop ---------- */
const HOOP = { x: 1.9, rimY: 2.26, rimZ: -0.95 + 0.21, R: 0.19, tube: 0.017, boardZ: -0.95, boardY: 2.52, boardHalfW: 0.5, boardHalfH: 0.37 };
const hoopHit = [];
const pendants = [], pendantHit = [];
(function mezz() {
  const zF = -1.4;
  mezzSlabMesh = box(15.4, 0.4, 4.6, matSlab, 6.1, 3.75, zF - 2.3); walkableMeshes.push(mezzSlabMesh);
  box(15.4, 0.5, 0.12, matBlack, 6.1, 3.3, zF + 0.02);
  for (let i = 0; i < 30; i++) cyl(0.018, 0.018, 1.0, matMetal, -1.4 + i * 0.52, 4.45, zF + 0.05, undefined, 10);
  const r1 = cyl(0.025, 0.025, 15.4, matMetal, 6.1, 4.97, zF + 0.05, undefined, 12); r1.rotation.z = Math.PI / 2;
  const r2 = cyl(0.015, 0.015, 15.4, matMetal, 6.1, 4.5, zF + 0.05, undefined, 10); r2.rotation.z = Math.PI / 2;
  const hx = HOOP.x, hz = HOOP.boardZ;
  // Steel drop-brackets connecting the backboard cleanly underneath the LED ticker mezzanine beam (y = 3.12)
  for (const sx of [-0.32, 0.32]) {
    box(0.04, 0.32, 0.04, matSteel, hx + sx, 3.00, zF + 0.04); // vertical drop-strap from mezzanine fascia underside
    box(0.04, 0.04, 0.44, matSteel, hx + sx, 2.86, (zF + 0.04 + hz) / 2); // upper horizontal arm to top of backboard
    box(0.04, 0.04, 0.44, matSteel, hx + sx, 2.28, (zF + 0.04 + hz) / 2); // lower stabilizer arm
    cyl(0.022, 0.022, 0.64, matMetal, hx + sx, 2.57, zF + 0.04, undefined, 10); // rear vertical spine post
  }
  // backboard: glass panel + frame + printed graphic
  const glass = rbox(1.02, 0.76, 0.02, 0.01, std({ color: 0xdddddd, roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.35 }), hx, HOOP.boardY, hz, undefined, 2); glass.castShadow = false; hoopHit.push(glass);
  hoopHit.push(plane(1.0, 0.74, basic({ map: backboardTex, transparent: true, side: THREE.DoubleSide }), hx, HOOP.boardY, hz + 0.012));
  for (const [w, h, x, y] of [[1.06, 0.03, 0, 0.385], [1.06, 0.03, 0, -0.385], [0.03, 0.8, -0.515, 0], [0.03, 0.8, 0.515, 0]]) box(w, h, 0.035, matSteel, hx + x, HOOP.boardY + y, hz);
  const rim = add(new THREE.Mesh(new THREE.TorusGeometry(HOOP.R, HOOP.tube, 12, 48), std({ color: 0xff5a12, roughness: 0.4, metalness: 0.3 }))); rim.position.set(hx, HOOP.rimY, HOOP.rimZ); rim.rotation.x = Math.PI / 2; hoopHit.push(rim);
  box(0.08, 0.05, 0.2, std({ color: 0xff5a12, roughness: 0.4 }), hx, HOOP.rimY, hz + 0.1);
  const netPts = []; const N = 16;
  const tiers = [[HOOP.R, HOOP.rimY], [0.155, HOOP.rimY - 0.14], [0.12, HOOP.rimY - 0.27], [0.1, HOOP.rimY - 0.38]];
  for (let t = 0; t < tiers.length - 1; t++) for (let i = 0; i < N; i++) {
    const a = i / N * Math.PI * 2, a2 = (i + 0.5) / N * Math.PI * 2, a3 = (i + 1) / N * Math.PI * 2;
    const P = (an, r, y) => V3(hx + Math.cos(an) * r, y, HOOP.rimZ + Math.sin(an) * r);
    const [r0, y0] = tiers[t], [r1n, y1] = tiers[t + 1];
    netPts.push(P(a, r0, y0), P(a2, r1n, y1), P(a2, r1n, y1), P(a3, r0, y0));
  }
  scene.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(netPts), new THREE.LineBasicMaterial({ color: 0xdddddd })));
  // Pendants, each hung from a pivot at the ceiling so the whole fitting can swing.
  // Everything below is positioned relative to that pivot rather than in world space.
  [[1.3, 3.5, -0.5], [1.55, 3.42, -0.85], [1.8, 3.34, -1.2]].forEach(([x, y, z]) => {
    const CEIL = 7.6, drop = CEIL - y;
    const pv = new THREE.Group(); pv.position.set(x, CEIL, z); scene.add(pv);
    const shade = add(new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.12, 20, 1, true), std({ color: 0x151515, roughness: 0.6, side: THREE.DoubleSide })), pv);
    shade.position.set(0, -drop + 0.06, 0);
    const bulb = sphere(0.035, matWhite, 0, -drop, 0, pv, 12, 10); bulb.castShadow = false;
    cyl(0.004, 0.004, drop - 0.12, matDark, 0, -0.12 - (drop - 0.12) / 2, 0, pv, 6).castShadow = false;
    const l = new THREE.PointLight(0xfff1d6, 1.2, 4.0, 2); l.position.set(0, -drop - 0.08, 0); pv.add(l);
    pendants.push({ pv, ax: 0, az: 0, vx: 0, vz: 0 });
    pendantHit.push(shade, bulb);
  });
  // speakers
  for (const [x, y, z] of [[0.2, 2.85, -3.15], [4.9, 3.05, -1.6]]) {
    rbox(0.3, 0.42, 0.3, 0.02, std({ color: 0x1e1c1a, roughness: 0.8 }), x, y, z);
    const w = cyl(0.09, 0.09, 0.02, std({ color: 0x0a0a0a, roughness: 0.9 }), x, y - 0.06, z + 0.155, undefined, 24); w.rotation.x = Math.PI / 2;
    const tw = cyl(0.03, 0.03, 0.02, std({ color: 0x222222, roughness: 0.5, metalness: 0.5 }), x, y + 0.13, z + 0.155, undefined, 16); tw.rotation.x = Math.PI / 2;
  }
})();



/* ——— a glass SUNROOF in the World's ceiling (Dec 29, 2026, Nishant:
   "also no sunroof") ——— framed panels + mullions set into the dark
   ceiling, the sky showing through, and two soft daylight shafts
   slanting down into the room. Static; at night (site theme) the sky
   panel becomes a moonroof, like the home page's. */
(function sunroof() {
  const cx = 5.6, cz = -2.2, w = 5.6, d = 4.8, y = 7.6;
  const frameM = std({ color: 0x2a2019, roughness: 0.6 });
  const skyMat = new THREE.MeshBasicMaterial({ map: skyDayTex, side: THREE.DoubleSide });
  const sky = plane(w - 0.3, d - 0.3, skyMat, cx, y - 0.02, cz); sky.rotation.x = Math.PI / 2; sky.castShadow = false;
  const sheen = plane(w - 0.3, d - 0.3, new THREE.MeshPhysicalMaterial({ color: 0xdff2ff, transparent: true, opacity: 0.07, roughness: 0.05, metalness: 0, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false }), cx, y - 0.16, cz);
  sheen.rotation.x = Math.PI / 2; sheen.castShadow = false;
  box(w, 0.16, 0.22, frameM, cx, y - 0.08, cz - d / 2 + 0.11);
  box(w, 0.16, 0.22, frameM, cx, y - 0.08, cz + d / 2 - 0.11);
  box(0.22, 0.16, d, frameM, cx - w / 2 + 0.11, y - 0.08, cz);
  box(0.22, 0.16, d, frameM, cx + w / 2 - 0.11, y - 0.08, cz);
  box(0.09, 0.1, d - 0.3, frameM, cx - w / 6, y - 0.07, cz);
  box(0.09, 0.1, d - 0.3, frameM, cx + w / 6, y - 0.07, cz);
  box(w - 0.3, 0.1, 0.09, frameM, cx, y - 0.07, cz);
  const entry = { mat: skyMat, shafts: [] };
  for (const [sx, sz] of [[4.4, -2.7], [6.9, -1.6]]) {
    const m = new THREE.MeshBasicMaterial({ map: shaftTex, transparent: true, opacity: 0.05, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const sh = plane(4.8, 3.2, m, sx, 5.0, sz); sh.rotation.set(0.10, 0.45, 0.30); sh.castShadow = false;
    entry.shafts.push(sh);
  }
  skySurfaces.push(entry);
  applySkyTheme();
})();

/* ——— the gallery (Dec 29, 2026): a wooden walkway along the shelves
   joining the stair landing to the mezzanine deck, so the second level
   is one connected floor. Posts below, a railing on the open side. ——— */
(function gallery() {
  const deckM = std({ color: 0xd9bc8f, roughness: 0.7 });
  const postM = std({ color: 0x8a6b45, roughness: 0.85 });
  galleryMesh = box(9.05, 0.09, 0.68, deckM, -6.05, 3.825, -3.02);
  walkableMeshes.push(galleryMesh);
  for (const px of [-9.9, -6.0, -2.1]) box(0.1, 3.82, 0.1, postM, px, 1.91, -3.32);
  for (let i = 0; i < 17; i++) cyl(0.018, 0.018, 1.0, matMetal, -10.35 + i * 0.55, 4.37, -2.70, undefined, 8);
  const r1 = cyl(0.025, 0.025, 9.0, matMetal, -6.05, 4.89, -2.70, undefined, 10); r1.rotation.z = Math.PI / 2;
  const r2 = cyl(0.015, 0.015, 9.0, matMetal, -6.05, 4.42, -2.70, undefined, 8); r2.rotation.z = Math.PI / 2;
})();

/* ——— The old CRT builder + the seven canvas 'portfolio' screens were
   removed (Nishant, Dec 29, 2026): the whole CRT stack is gone from the
   tatami bay, replaced by one lyric speaker — see the speaker build in
   the tatami bay section below. TV mode is unreachable now (tvHit stays
   empty, no CRTs to click), so the mode code below simply never fires. ——— */
/* ---------- neon sign, TVs, scribble ---------- */
const tvTextures = [];
const TV = [];
const tvHit = [];
const neon = { plane: null, light: null, glow: null, off: 0 };
const matBrass = std({ color: 0xd8b24a, roughness: 0.28, metalness: 0.88 });
const neonStringHit = [];
let neonAudioCtx = null;
function playNeonSound(type) {
  try {
    if (!neonAudioCtx) neonAudioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (neonAudioCtx.state === 'suspended') neonAudioCtx.resume();
    const now = neonAudioCtx.currentTime;
    if (type === 'pull') {
      for (let i = 0; i < 3; i++) {
        const osc = neonAudioCtx.createOscillator();
        const gain = neonAudioCtx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(2400 + i * 400 + Math.random() * 200, now + i * 0.022);
        gain.gain.setValueAtTime(0.04, now + i * 0.022);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.022 + 0.035);
        osc.connect(gain); gain.connect(neonAudioCtx.destination);
        osc.start(now + i * 0.022); osc.stop(now + i * 0.022 + 0.04);
      }
    } else if (type === 'click') {
      const osc = neonAudioCtx.createOscillator();
      const gain = neonAudioCtx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(920, now);
      osc.frequency.exponentialRampToValueAtTime(140, now + 0.026);
      gain.gain.setValueAtTime(0.24, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.034);
      osc.connect(gain); gain.connect(neonAudioCtx.destination);
      osc.start(now); osc.stop(now + 0.04);

      const osc2 = neonAudioCtx.createOscillator();
      const gain2 = neonAudioCtx.createGain();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(220, now);
      osc2.frequency.exponentialRampToValueAtTime(45, now + 0.06);
      gain2.gain.setValueAtTime(0.2, now);
      gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
      osc2.connect(gain2); gain2.connect(neonAudioCtx.destination);
      osc2.start(now); osc2.stop(now + 0.07);
    } else if (type === 'hum') {
      const osc = neonAudioCtx.createOscillator();
      const filter = neonAudioCtx.createBiquadFilter();
      const gain = neonAudioCtx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(120, now + 0.03);
      filter.type = 'lowpass'; filter.frequency.setValueAtTime(360, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.06, now + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.connect(filter); filter.connect(gain); gain.connect(neonAudioCtx.destination);
      osc.start(now + 0.03); osc.stop(now + 0.30);
    }
  } catch (e) {}
}

const neonSwitch = {
  anchor: new THREE.Vector3(6.55, 2.44, -5.72),
  length: 0.54,
  pullDist: 0,
  pullVel: 0,
  thetaX: 0,
  thetaZ: 0,
  omegaX: 0,
  omegaZ: 0,
  isDragging: false,
  dragStartY: 0,
  dragStartDist: 0,
  hasToggledThisDrag: false,
  autoPullT: -1,
  autoToggled: false,
  group: null,
  hitMesh: null,
  beads: [],
  line: null,
  fob: null,
  on: true,
  flickerT: 0,
  targetIntensity: 1.8 // Reduced comfortable brightness (was 7.0!)
};

function toggleNeon() {
  neonSwitch.on = !neonSwitch.on;
  playNeonSound('click');
  if (neonSwitch.on) {
    playNeonSound('hum');
    neonSwitch.flickerT = 0.26;
    if (neon.plane) {
      neon.plane.material.map = neonTex;
      neon.plane.material.opacity = 0.95;
      neon.plane.material.needsUpdate = true;
    }
  } else {
    neonSwitch.flickerT = 0;
    if (neon.light) neon.light.intensity = 0;
    if (neon.glow) neon.glow.material.opacity = 0;
    if (neon.plane) {
      neon.plane.material.map = neonOffTex;
      neon.plane.material.opacity = 0.35;
      neon.plane.material.needsUpdate = true;
    }
  }
}

function updateNeonStringVisuals() {
  if (!neonSwitch.line || !neonSwitch.fob) return;
  const A = neonSwitch.anchor;
  const L = Math.max(0.2, neonSwitch.length + neonSwitch.pullDist);
  const tx = neonSwitch.thetaX, tz = neonSwitch.thetaZ;
  
  const tipX = A.x + L * Math.sin(tx) * Math.cos(tz);
  const tipY = A.y - L * Math.cos(tx) * Math.cos(tz);
  const tipZ = A.z + L * Math.sin(tz);
  
  const posArr = neonSwitch.line.geometry.attributes.position.array;
  const nBeads = neonSwitch.beads.length;
  for (let i = 0; i <= nBeads; i++) {
    const s = i / nBeads;
    const bend = Math.sin(Math.PI * s) * 0.024;
    const px = A.x + s * (tipX - A.x) - neonSwitch.omegaX * bend;
    const py = A.y + s * (tipY - A.y);
    const pz = A.z + s * (tipZ - A.z) - neonSwitch.omegaZ * bend;
    posArr[i * 3] = px; posArr[i * 3 + 1] = py; posArr[i * 3 + 2] = pz;
    if (i < nBeads) {
      neonSwitch.beads[i].position.set(px, py, pz);
    }
  }
  neonSwitch.line.geometry.attributes.position.needsUpdate = true;
  
  neonSwitch.fob.position.set(tipX, tipY, tipZ);
  neonSwitch.fob.rotation.z = -tx;
  neonSwitch.fob.rotation.x = tz;

  if (neonSwitch.hitMesh) {
    neonSwitch.hitMesh.position.set((A.x + tipX) * 0.5, (A.y + tipY) * 0.5, (A.z + tipZ) * 0.5);
    neonSwitch.hitMesh.rotation.z = -tx;
    neonSwitch.hitMesh.rotation.x = tz;
  }
}

function stepNeonSwitch(dt) {
  const cdt = Math.min(dt, 0.05);

  if (neonSwitch.autoPullT >= 0) {
    neonSwitch.autoPullT += cdt;
    if (neonSwitch.autoPullT < 0.08) {
      neonSwitch.pullDist = (neonSwitch.autoPullT / 0.08) * 0.14;
    } else if (neonSwitch.autoPullT < 0.12) {
      if (!neonSwitch.autoToggled) {
        toggleNeon();
        neonSwitch.autoToggled = true;
      }
      neonSwitch.pullDist = 0.14;
    } else {
      neonSwitch.pullDist = 0.14;
      neonSwitch.pullVel = -2.4;
      neonSwitch.omegaX += (Math.random() - 0.5) * 2.8 + (Math.random() < 0.5 ? 1.5 : -1.5);
      neonSwitch.omegaZ += 1.8 + Math.random() * 0.7;
      neonSwitch.autoPullT = -1;
    }
  }

  if (!neonSwitch.isDragging && neonSwitch.autoPullT < 0) {
    const kSpring = 280, dSpring = 18;
    const springAcc = -kSpring * neonSwitch.pullDist - dSpring * neonSwitch.pullVel;
    neonSwitch.pullVel += springAcc * cdt;
    neonSwitch.pullDist += neonSwitch.pullVel * cdt;
    if (Math.abs(neonSwitch.pullDist) < 0.001 && Math.abs(neonSwitch.pullVel) < 0.005) {
      neonSwitch.pullDist = 0; neonSwitch.pullVel = 0;
    }
  }

  const effLen = Math.max(0.2, neonSwitch.length + neonSwitch.pullDist);
  const g = 9.81, damp = 1.35;
  const accX = -(g / effLen) * Math.sin(neonSwitch.thetaX) - damp * neonSwitch.omegaX;
  neonSwitch.omegaX += accX * cdt;
  neonSwitch.thetaX += neonSwitch.omegaX * cdt;

  const accZ = -(g / effLen) * Math.sin(neonSwitch.thetaZ) - damp * neonSwitch.omegaZ;
  neonSwitch.omegaZ += accZ * cdt;
  neonSwitch.thetaZ += neonSwitch.omegaZ * cdt;

  neonSwitch.thetaX = Math.max(-1.15, Math.min(1.15, neonSwitch.thetaX));
  neonSwitch.thetaZ = Math.max(-0.25, Math.min(1.15, neonSwitch.thetaZ));

  updateNeonStringVisuals();

  if (neonSwitch.flickerT > 0) {
    neonSwitch.flickerT -= cdt;
    const prog = 1 - Math.max(0, neonSwitch.flickerT / 0.26);
    let fVal = 1;
    if (prog < 0.15) fVal = 0.2;
    else if (prog < 0.35) fVal = 1.35;
    else if (prog < 0.50) fVal = 0.15;
    else if (prog < 0.70) fVal = 1.15;
    else if (prog < 0.85) fVal = 0.45;
    else fVal = 1.0;

    if (neon.light) neon.light.intensity = neonSwitch.targetIntensity * fVal;
    if (neon.glow) neon.glow.material.opacity = 0.035 * fVal;
    if (neon.plane) neon.plane.material.opacity = 0.45 + 0.5 * fVal;
  }
}

// LED ticker spanning all the way across the mezzanine fascia (-1.55 to 9.65)
const ticker = plane(11.2, 0.28, basic({ map: tickerTex, color: 0xff4d00, toneMapped: false }), 4.05, 3.3, -1.27); ticker.castShadow = false;
rbox(11.3, 0.36, 0.05, 0.01, std({ color: 0x0a0a0a, roughness: 0.6 }), 4.05, 3.3, -1.3);
const tickerLight = new THREE.PointLight(0xff4d00, 2.5, 6, 2); tickerLight.position.set(3.2, 3.15, -0.9); scene.add(tickerLight);

/* ---------- room life: Vihaan's quad and planted greenery ---------- */
const quad = { group: new THREE.Group(), wheels: [], riding: false, parked: { x: -1.6, z: 0.35 } };
scene.add(quad.group);
const quadRed = std({ color: 0xc92735, roughness: 0.42, metalness: 0.18 });
const quadDark = std({ color: 0x202630, roughness: 0.72 });
const quadRubber = std({ color: 0x17191e, roughness: 0.88 });
const quadMetal = std({ color: 0x9da7b2, metalness: 0.55, roughness: 0.34 });
const quadSeat = std({ color: 0x20242a, roughness: 0.56 });
function quadTube(a, b, radius, material) {
  const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b), d = end.clone().sub(start);
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, d.length(), 10), material);
  mesh.position.copy(start.add(end).multiplyScalar(0.5)); mesh.quaternion.setFromUnitVectors(UP, d.normalize());
  quad.group.add(mesh); mesh.castShadow = true; return mesh;
}
for (const x of [-0.34, 0.34]) for (const z of [-0.25, 0.25]) {
  const wheel = new THREE.Group(); wheel.position.set(x, 0.18, z); wheel.rotation.y = Math.PI / 2;
  wheel.add(new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.045, 8, 20), quadRubber));
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.10, 12), quadDark); hub.rotation.x = Math.PI / 2; wheel.add(hub);
  const tread = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.012, 5, 20), quadMetal); tread.rotation.y = Math.PI / 2; wheel.add(tread);
  quad.group.add(wheel); quad.wheels.push(wheel);
}
// A compact red body, black seat, four treaded wheels, and child-sized handlebars.
rbox(.78,.16,.48,.07,quadRed,0,.39,0,quad.group);
rbox(.30,.12,.35,.04,quadRed,.25,.50,0,quad.group);
rbox(.30,.08,.28,.035,quadDark,-.25,.49,0,quad.group);
rbox(.32,.055,.22,.025,quadSeat,-.18,.57,0,quad.group);
rbox(.08,.22,.08,.03,quadRed,.02,.52,0,quad.group);
quadTube([.33,.57,0],[.40,.78,0],.025,quadMetal);
quadTube([.30,.78,-.18],[.50,.78,.18],.025,quadDark);
rbox(.78,.07,.07,.025,quadDark,.02,.24,0,quad.group);
for (const z of [-.16,.16]) {
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(.055,12,10), std({color:0xffe7a4,emissive:0xffcb55,emissiveIntensity:.35}));
  lamp.position.set(.42,.52,z); quad.group.add(lamp);
}
for (const x of [-.34,.34]) {
  const guard = new THREE.Mesh(new THREE.TorusGeometry(.20,.025,7,18,Math.PI),quadRed);
  guard.position.set(x,.19,0); guard.rotation.z=Math.PI; quad.group.add(guard);
}
function updateQuadPose(x, z, yaw = vihaanState.yaw) {
  const heights = quad.wheels.map(w => getWalkHeight(x + w.position.x * Math.cos(yaw) + w.position.z * Math.sin(yaw), z - w.position.x * Math.sin(yaw) + w.position.z * Math.cos(yaw)));
  const rear = (heights[0] + heights[1]) / 2, front = (heights[2] + heights[3]) / 2;
  quad.group.position.set(x, (Math.min(...heights) + Math.max(...heights)) / 2, z);
  quad.group.rotation.set(0, yaw, Math.atan2(front - rear, 0.68));
  quad.wheels.forEach(w => { w.rotation.x += vihaanState.velocity * 0.14; });
}
function makePlant(x, z, size = 1, species = 'ficus') {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(size); scene.add(g);
  g.userData.species = species;
  const potMat = std({ color: 0xb85f38, roughness: 0.82 });
  const soilMat = std({ color: 0x33251b, roughness: 1 });
  const leafMats = [std({ color: 0x287247, roughness: 0.84 }),std({ color: 0x4e9a57, roughness: 0.82 }),std({ color: 0x8fbd57, roughness: 0.82 })];
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(.22,.16,.32,16),potMat); pot.position.y=.16; g.add(pot); pot.castShadow=true;
  const soil = new THREE.Mesh(new THREE.CylinderGeometry(.19,.19,.025,16),soilMat); soil.position.y=.325; g.add(soil);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(.055,.075,.38,10),std({color:0x73502e,roughness:.92}));
  stem.position.y=.51; g.add(stem); stem.castShadow=true;
  const count = species === 'snake' ? 5 : species === 'succulent' ? 9 : 7;
  for (let i=0;i<count;i++) {
    const angle=i*Math.PI*2/count, len=.42+(i%3)*.08;
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(species==='succulent'?.105:.15,12,10),leafMats[i%3]);
    if (species === 'snake' || species === 'aloe') { leaf.scale.set(.32,species==='aloe'?1.9:2.5,.42); leaf.position.set(Math.cos(angle)*.11,.65,Math.sin(angle)*.11); leaf.rotation.z=-Math.cos(angle)*.17; }
    else if (species === 'palm' || species === 'bird-of-paradise') { leaf.scale.set(.28,2.0,.3); leaf.position.set(Math.cos(angle)*.24,.68,Math.sin(angle)*.24); leaf.rotation.z=-Math.cos(angle)*.7; leaf.rotation.x=Math.sin(angle)*.7; }
    else if(species==='fern') { leaf.scale.set(.2,1.25,.23);leaf.position.set(Math.cos(angle)*.24,.55+len*.32,Math.sin(angle)*.24);leaf.rotation.z=-Math.cos(angle)*.5;leaf.rotation.x=Math.sin(angle)*.5; }
    else if(species==='monstera') { leaf.scale.set(1.15,.72,.22);leaf.position.set(Math.cos(angle)*.22,.64+len*.12,Math.sin(angle)*.22);leaf.rotation.y=angle;leaf.rotation.z=-Math.cos(angle)*.25; }
    else { leaf.scale.set(.62,1.45,.72); leaf.position.set(Math.cos(angle)*.17,.48+len*.38,Math.sin(angle)*.17); leaf.rotation.z=-Math.cos(angle)*.42; leaf.rotation.x=Math.sin(angle)*.35; }
    g.add(leaf); leaf.castShadow=true;
  }
  const center=new THREE.Mesh(new THREE.SphereGeometry(.17,12,10),leafMats[1]); center.position.y=.68;g.add(center);
  if (species === 'flower') for(let i=0;i<5;i++){const p=new THREE.Mesh(new THREE.SphereGeometry(.07,10,8),std({color:0xf3b6cf,roughness:.8}));const a=i*Math.PI*2/5;p.position.set(Math.cos(a)*.11,.89,Math.sin(a)*.11);p.scale.set(1,.45,1);g.add(p);}
  return g;
}
const roomPlants = [makePlant(-11.75,1.1,1.15,'palm'),makePlant(-11.55,-5.15,.92,'snake'),makePlant(-3.7,1.0,.88,'bird-of-paradise'),makePlant(7.8,2.1,1.05,'ficus'),makePlant(4.25,-4.9,.86,'fern'),makePlant(-4.95,-4.15,.46,'succulent'),makePlant(-7.45,.55,.82,'monstera'),makePlant(7.4,.45,.48,'flower'),makePlant(-4.35,-4.45,.55,'aloe'),makePlant(3.8,.55,.42,'snake'),makePlant(-4.8,.8,.76,'fern'),makePlant(-4.45,-4.25,.72,'ficus'),makePlant(2.7,.9,.72,'succulent'),makePlant(-2.6,1.25,.62,'bird-of-paradise')];
function makeLargePlant(x,z,type) {
  const g=new THREE.Group();g.position.set(x,0,z);scene.add(g);
  const potMat=std({color:0x6d5140,roughness:.8}),soilMat=std({color:0x30251d,roughness:1});
  const pot=new THREE.Mesh(new THREE.CylinderGeometry(.52,.42,.56,20),potMat);pot.position.y=.28;pot.castShadow=true;g.add(pot);
  const soil=new THREE.Mesh(new THREE.CylinderGeometry(.49,.49,.025,20),soilMat);soil.position.y=.565;g.add(soil);
  const trunkMat=std({color:type==='ficus'?0x725035:0x9b7146,roughness:.92});
  if(type==='ficus'){
    const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.10,.16,1.50,12),trunkMat);trunk.position.y=1.30;trunk.castShadow=true;g.add(trunk);
    const greens=[0x287247,0x3e8450,0x639d4a].map(color=>std({color,roughness:.84}));
    for(const [x0,y0,z0,s] of [[0,2.18,0,.62],[-.42,2.03,0,.50],[.4,2.04,0,.52],[0,2.48,.30,.48],[0,2.43,-.32,.48]]){
      const leaf=new THREE.Mesh(new THREE.SphereGeometry(1,14,12),greens[Math.round((x0+0.5)*2)%greens.length]);leaf.position.set(x0,y0,z0);leaf.scale.set(s,s*.78,s*.72);leaf.castShadow=true;g.add(leaf);
    }
  }else if(type==='palm'){
    const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.085,.16,1.75,12),trunkMat);trunk.position.set(0,1.44,0);trunk.rotation.z=-.06;trunk.castShadow=true;g.add(trunk);
    const green=std({color:0x35834b,roughness:.82});
    for(let i=0;i<9;i++){
      const a=i*Math.PI*2/9,frond=new THREE.Mesh(new THREE.SphereGeometry(1,12,10),green);
      frond.position.set(Math.cos(a)*.42,2.35+Math.sin(i*2.1)*.08,Math.sin(a)*.42);
      frond.scale.set(.13,.52,.10);frond.rotation.z=-Math.cos(a)*.78;frond.rotation.x=Math.sin(a)*.55;frond.castShadow=true;g.add(frond);
    }
  }else{
    const green=std({color:0x3d914d,roughness:.82});
    for(let i=0;i<6;i++){
      const a=i*Math.PI*2/6,leaf=new THREE.Mesh(new THREE.SphereGeometry(1,14,12),green);
      leaf.position.set(Math.cos(a)*.32,1.65+(i%3)*.34,Math.sin(a)*.32);leaf.scale.set(.2,.95,.16);leaf.rotation.z=-Math.cos(a)*.38;leaf.rotation.x=Math.sin(a)*.42;leaf.castShadow=true;g.add(leaf);
    }
    const flower=new THREE.Mesh(new THREE.ConeGeometry(.11,.55,8),std({color:0xff8c36,roughness:.68}));flower.position.set(.15,2.8,.1);flower.rotation.z=-.3;g.add(flower);
  }
  return g;
}
const largeRoomPlants=[makeLargePlant(11.3,4.5,'ficus'),makeLargePlant(9.7,3.0,'palm'),makeLargePlant(11.1,1.25,'bird-of-paradise')];
// A matching blue quad is parked beside Ahaan when Play Together is enabled.
const ahaanQuad={group:quad.group.clone(true),wheels:[],parked:{x:2.35,z:.45}};
ahaanQuad.group.traverse(o=>{if(o.isMesh&&o.material===quadRed)o.material=std({color:0x2673e8,roughness:.42,metalness:.18});});
ahaanQuad.wheels=ahaanQuad.group.children.filter(o=>o.isGroup&&o.children.some(c=>c.geometry?.type==='TorusGeometry'));
scene.add(ahaanQuad.group); ahaanQuad.group.position.set(ahaanQuad.parked.x,0,ahaanQuad.parked.z); ahaanQuad.group.visible=false;
function updateAhaanQuadPose(x,z,yaw=ahaanState.yaw){
  const heights=ahaanQuad.wheels.map(w=>getWalkHeight(x+w.position.x*Math.cos(yaw)+w.position.z*Math.sin(yaw),z-w.position.x*Math.sin(yaw)+w.position.z*Math.cos(yaw)));
  const rear=(heights[0]+heights[1])/2,front=(heights[2]+heights[3])/2;
  ahaanQuad.group.position.set(x,(Math.min(...heights)+Math.max(...heights))/2,z);
  ahaanQuad.group.rotation.set(0,yaw,Math.atan2(front-rear,.68));
  ahaanQuad.wheels.forEach(w=>{w.rotation.x+=ahaanState.velocity*.14;});
}
function animateJetpackFlames(pack,enabled,thrust,t){
  const amount=enabled?(thrust?1:.28):0;
  for(let i=0;i<pack.userData.flames.length;i++){
    const flame=pack.userData.flames[i],wave=Math.sin(t*7+i*1.7)*.08+Math.sin(t*3.5+i)*.04;
    flame.visible=enabled;
    const size=enabled?(.72+amount*.42+wave):.72;
    flame.scale.set(size,size+wave,size);
    flame.material.emissiveIntensity=enabled?(.75+amount*.55+wave*.35):.75;
  }
}
function makeJetpack(owner,color){const g=new THREE.Group();owner.add(g);g.position.set(-.12,.4,0);const tank=std({color,metalness:.25,roughness:.48});rbox(.09,.32,.36,.035,tank,-.04,0,0,g);for(const z of [-.21,.21]){const c=new THREE.Mesh(new THREE.CylinderGeometry(.065,.07,.34,12),tank);c.position.set(-.04,0,z);g.add(c);const nozzle=new THREE.Mesh(new THREE.ConeGeometry(.05,.1,12),std({color:0xffad48,emissive:0xff7618,emissiveIntensity:1}));nozzle.position.set(-.04,-.22,z);nozzle.rotation.z=Math.PI;nozzle.visible=false;g.add(nozzle);g.userData.flames??=[];g.userData.flames.push(nozzle);}return g;}
const vihaanJetpack=makeJetpack(personGroup,0x34465c),ahaanJetpack=makeJetpack(ahaanGroup,0x2583d8);
/* ——— Broom flight (Nishant, Dec 29, 2026): Vihaan's broomstick. It reuses
   the jetpack flight state wholesale (Shift toggles, Space rises, arrows
   steer, same ceiling + camera lift) — only the ride changes: jetpack put
   away, broom out, seated astride with the sitting pose's forward lean. ——— */
const broomGroup = new THREE.Group(); broomGroup.position.set(0, 0.40, 0); broomGroup.visible = false; personGroup.add(broomGroup);
{
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.024, 1.5, 10), std({ color: 0x8a5a2b, roughness: 0.62 }));
  shaft.rotation.z = Math.PI / 2; shaft.position.set(-0.08, 0, 0); shaft.castShadow = true; broomGroup.add(shaft);
  const straw = std({ color: 0xc9a227, roughness: 1 });
  const bristle = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.36, 12), straw);
  bristle.rotation.z = -Math.PI / 2; bristle.position.set(-0.95, 0, 0); bristle.castShadow = true; broomGroup.add(bristle);
  for (const tilt of [-0.16, 0.16]) {
    const fan = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.3, 10), straw);
    fan.rotation.z = -Math.PI / 2; fan.rotation.x = tilt; fan.position.set(-0.93, 0, tilt * 0.22); broomGroup.add(fan);
  }
  const binding = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.07, 10), std({ color: 0x5a3a14, roughness: 0.7 }));
  binding.rotation.z = Math.PI / 2; binding.position.set(-0.76, 0, 0); broomGroup.add(binding);
}
const broom = { on: false, landing: false, group: broomGroup };
function setBroom(on) {
  if (on) {
    broom.on = true; broom.landing = false;
    broomGroup.visible = true; vihaanJetpack.visible = false;
    vihaanState.flight = true;
  } else {
    if (!broom.on) return;
    broom.on = false; broom.landing = true; // the broom stays under him until he touches down
    vihaanState.flight = false; vihaanState.flightRiseHeld = false;
  }
}
// A small woven rug warms the open lounge without creating a movement obstacle.
rbox(2.5,.035,1.55,.12,std({color:0x79543f,roughness:.96}),5.45,.018,-2.35);
rbox(2.28,.018,1.33,.08,std({color:0xc49a69,roughness:.96}),5.45,.045,-2.35);
quad.group.position.set(quad.parked.x,0,quad.parked.z);quad.group.visible=true;updateQuadPose(quad.parked.x,quad.parked.z,0);
const skateboard={group:new THREE.Group(),wheels:[],wheelAngle:0,wheelRadius:.06,lastPose:V3(-8.5,0,-.7),riding:false,grinding:false,sequence:'idle',sequenceT:0,parked:{x:-8.5,z:-.7}};
scene.add(skateboard.group);
const boardDeck=std({color:0xe4b96f,roughness:.58}),boardGrip=std({color:0x29313d,roughness:.9});
rbox(.62,.055,.22,.04,boardDeck,0,.145,0,skateboard.group);
rbox(.50,.012,.18,.025,boardGrip,0,.179,0,skateboard.group);
const boardTruck=std({color:0x9ba7b3,metalness:.62,roughness:.34}),boardRubber=std({color:0x242a31,roughness:.78}),boardHub=std({color:0xe0a548,metalness:.35,roughness:.42});
for(const x of [-.19,.19]){
  rbox(.085,.018,.25,.012,boardTruck,x,.056,0,skateboard.group);
  const axle=new THREE.Mesh(new THREE.CylinderGeometry(.012,.012,.33,10),boardTruck);axle.rotation.x=Math.PI/2;axle.position.set(x,.045,0);skateboard.group.add(axle);
}
for(const x of [-.19,.19])for(const z of [-.16,.16]){
  const mount=new THREE.Group();mount.position.set(x,.05,z);mount.rotation.x=Math.PI/2;skateboard.group.add(mount);
  const wheel=new THREE.Group();mount.add(wheel);skateboard.wheels.push(wheel);
  wheel.add(new THREE.Mesh(new THREE.CylinderGeometry(.06,.06,.046,20),boardRubber));
  wheel.add(new THREE.Mesh(new THREE.CylinderGeometry(.026,.026,.048,16),boardHub));
  for(const side of [-.018,.018]){const tread=new THREE.Mesh(new THREE.TorusGeometry(.052,.006,6,20),boardTruck);tread.rotation.x=Math.PI/2;tread.position.y=side;wheel.add(tread);}
}
function updateSkateboardPose(x,z,yaw=vihaanState.yaw,grinding=skateboard.grinding){
  const dx=x-skateboard.lastPose.x,dz=z-skateboard.lastPose.z;
  const forwardDistance=dx*Math.cos(yaw)-dz*Math.sin(yaw);
  if(Math.abs(forwardDistance)>.000001)skateboard.wheelAngle=THREE.MathUtils.euclideanModulo(skateboard.wheelAngle+forwardDistance/skateboard.wheelRadius,Math.PI*2);
  skateboard.lastPose.set(x,0,z);
  const surface=getWalkHeight(x,z)+(grinding?1.05:.01);
  skateboard.group.position.set(x,surface,z);skateboard.group.rotation.set(0,yaw,grinding?-Math.atan(RISE/RUN):0);
  skateboard.wheels.forEach(w=>{w.rotation.y=skateboard.wheelAngle;});
}
updateSkateboardPose(skateboard.parked.x,skateboard.parked.z,0,false);
if(TV[0]){skateboard.parked={x:TV[0].group.position.x,y:TV[0].group.position.y+TV[0].h/2+.01,z:TV[0].group.position.z};skateboard.group.position.set(skateboard.parked.x,skateboard.parked.y,skateboard.parked.z);skateboard.lastPose.set(skateboard.parked.x,0,skateboard.parked.z);}

/* ---------- aquarium + lyric speaker (items 2/4/5/8, Dec 29, 2026) ----------
   A long, low tank wall-to-wall across the tatami bay; the COTODAMA-style
   lyric speaker sits on top of it with a plain companion box. The fish are
   the room's ONE allowed moving thing (Nishant's explicit exception).
   The speaker's glass is a still poster until a song with timed lyrics is
   actually playing; then it becomes kinetic type, line by line. */
let playpauseTex = null; let playGlyphShowsPause = false; let paintBtnGlyphRef = null;
const speakerHit = [];
const speakerZoomHit = []; // cabinet + face: a click zooms into the music browser (Dec 29)
const speakerButtons = {};
let lyricTex = null;
const lyricView = { sig: '', mode: 'poster', line: -1, word: -1, settle: 1 };
const AQ = { x0: 3.42, x1: 7.88, zC: -3.92, depth: 0.64, standTop: 0.30, top: 0.96 };
const aquariumFish = [];

function fitLine(g, text, cx, y, maxW, baseSize) {
  let s = baseSize;
  g.font = 'italic 600 ' + s + 'px Georgia, "Times New Roman", serif';
  while (s > 24 && g.measureText(text).width > maxW) { s -= 3; g.font = 'italic 600 ' + s + 'px Georgia, "Times New Roman", serif'; }
  let t = text;
  if (g.measureText(t).width > maxW) { while (t.length > 4 && g.measureText(t + '…').width > maxW) t = t.slice(0, -1); t += '…'; }
  g.fillText(t, cx, y);
}

function drawCurrentLine(g, text, wordIdx, settle) {
  const words = text.split(/\s+/).filter(Boolean);
  const n = words.length;
  if (!n) return;
  const cx = 512;
  let size = 46, subLines = null;
  for (const s of [76, 68, 60, 52, 46]) {
    g.font = 'italic 700 ' + s + 'px Georgia, "Times New Roman", serif';
    if (g.measureText(text).width <= 920) { size = s; subLines = [words.map((_, i) => i)]; break; }
  }
  if (!subLines) {
    size = 52;
    g.font = 'italic 700 ' + size + 'px Georgia, "Times New Roman", serif';
    const linesIdx = [[]]; let cur = '';
    words.forEach((w, i) => {
      const trial = cur ? cur + ' ' + w : w;
      if (g.measureText(trial).width > 920 && linesIdx[linesIdx.length - 1].length) { linesIdx.push([i]); cur = w; }
      else { linesIdx[linesIdx.length - 1].push(i); cur = trial; }
    });
    subLines = linesIdx.slice(0, 2);
    if (linesIdx.length > 2) subLines[1] = subLines[1].concat(linesIdx.slice(2).flat());
  }
  const lineH = size * 1.28;
  const y0 = 548 - (subLines.length - 1) * lineH / 2;
  const spaceW = g.measureText(' ').width;
  g.textBaseline = 'middle';
  subLines.forEach((idxs, li) => {
    const total = idxs.reduce((a, wi) => a + g.measureText(words[wi]).width, 0) + spaceW * (idxs.length - 1);
    let x = cx - total / 2;
    const y = y0 + li * lineH;
    for (const wi of idxs) {
      const wtext = words[wi];
      const ww = g.measureText(wtext).width;
      let alpha, yOff = 0;
      if (wi < wordIdx) alpha = 1;
      else if (wi === wordIdx) { alpha = 0.45 + 0.55 * settle; yOff = (1 - settle) * 13; }
      else alpha = 0.10;
      g.save();
      g.globalAlpha = alpha;
      g.textAlign = 'left';
      g.shadowColor = 'rgba(255,190,90,0.85)';
      g.shadowBlur = wi <= wordIdx ? 24 : 0;
      g.fillStyle = '#fff6e2';
      g.fillText(wtext, x, y + yOff);
      g.restore();
      x += ww + spaceW;
    }
  });
  g.globalAlpha = 1; g.shadowBlur = 0; g.textAlign = 'center';
}

function paintKaraoke(g, meta) {
  const lines = meta.lines, i = lyricView.line;
  const prev = i > 0 ? lines[i - 1][1] : '';
  const next = (i + 1 >= 0 && i + 1 < lines.length) ? lines[i + 1][1] : '';
  g.shadowBlur = 0;
  if (prev) { g.fillStyle = 'rgba(255,246,226,0.36)'; fitLine(g, prev, 512, 318, 930, 42); }
  if (next) { g.fillStyle = 'rgba(255,246,226,0.27)'; fitLine(g, next, 512, 776, 930, 42); }
  if (i >= 0 && i < lines.length) drawCurrentLine(g, lines[i][1], lyricView.word, lyricView.settle);
}

function paintLyric(g) {
  const w = 1024, h = 1024;
  g.setTransform(1.5, 0, 0, 1.5, 0, 0); // canvas is 1536px; paint in 1024 space
  // Marshall rebuild (Dec 29, 2026, Nishant's direction change): the
  // speaker is a black Marshall-style cabinet again, and this canvas is
  // its front face - deep charcoal black with a warm glow behind the
  // words, like a lit display behind dark glass.
  g.fillStyle = '#0b0a08'; g.fillRect(0, 0, w, h);
  for (const sm of [[512, 420, 430, 0.16], [512, 660, 340, 0.10]]) {
    const rg = g.createRadialGradient(sm[0], sm[1], 0, sm[0], sm[1], sm[2]);
    rg.addColorStop(0, 'rgba(255,196,96,' + sm[3] + ')'); rg.addColorStop(1, 'rgba(255,196,96,0)');
    g.fillStyle = rg; g.fillRect(0, 0, w, h);
  }
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.shadowBlur = 0;
  const meta = lyricMeta();
  const hasSong = npState.loaded && !!npState.name; // a track is present (its id may be missing - that must not summon the poster's words)
  const title = hasSong ? (meta ? meta.title : cleanSongName(npState.name)) : "CAN'T STOP THE FEELING!";
  const artist = hasSong ? (meta ? meta.artist : (npState.artists || '')) : 'JUSTIN TIMBERLAKE · TROLLS';
  // The song detail, big and bright (item 2) - readable from the room.
  let ts = 60;
  g.font = '700 ' + ts + 'px "Geist", Arial, sans-serif';
  while (ts > 28 && g.measureText('♪ ' + title).width > 950) { ts -= 4; g.font = '700 ' + ts + 'px "Geist", Arial, sans-serif'; }
  g.shadowColor = 'rgba(255,180,80,0.55)'; g.shadowBlur = 16; g.fillStyle = '#ffdf9e';
  g.fillText('♪ ' + title, w / 2, 92);
  g.shadowBlur = 0;
  if (artist) {
    let as = 36;
    const artistUp = artist.toUpperCase();
    g.font = '600 ' + as + 'px "Geist Mono", monospace';
    while (as > 18 && g.measureText(artistUp).width > 950) { as -= 2; g.font = '600 ' + as + 'px "Geist Mono", monospace'; }
    g.fillStyle = 'rgba(255,255,255,0.96)';
    g.fillText(artistUp, w / 2, 152);
  }
  g.fillStyle = 'rgba(255,190,90,0.55)'; g.fillRect(w / 2 - 280, 192, 560, 3);
  if (lyricView.mode === 'karaoke' && meta) {
    paintKaraoke(g, meta);
  } else if (hasSong) {
    // A track IS playing but it has NO entry in the lyrics book (an
    // instrumental, or any song played from outside the book - Dec 29
    // fix, Nishant: "why lyrics not syncing"): show this track's own
    // title and admit there are no words. NEVER another song's lyrics.
    // Karaoke above only ever runs for an exact track-id match.
    g.shadowColor = 'rgba(255,180,90,0.7)'; g.shadowBlur = 30; g.fillStyle = '#fff6e2';
    g.font = '92px Georgia, "Times New Roman", serif';
    g.fillText('\u{1F3B5}', w / 2, 420);
    g.font = 'italic 600 54px Georgia, "Times New Roman", serif';
    g.fillText("I don't have the words", w / 2, 556);
    g.fillText('for this one in my book', w / 2, 636);
    g.shadowBlur = 0;
  } else {
    g.font = 'italic 600 84px Georgia, "Times New Roman", serif';
    g.shadowColor = 'rgba(255,190,90,0.85)'; g.shadowBlur = 34; g.fillStyle = '#fff6e2';
    g.fillText("I got this feelin'", w / 2, 356);
    g.fillText('inside my bones', w / 2, 474);
    g.font = 'italic 600 66px Georgia, "Times New Roman", serif'; g.shadowBlur = 26;
    g.fillText('It goes electric, wavey', w / 2, 606);
    g.fillText('when I turn it on', w / 2, 714);
    g.shadowBlur = 0;
  }
  g.font = '600 25px "Geist Mono", monospace'; g.fillStyle = 'rgba(255,207,135,0.8)';
  g.fillText('♪ LIVING WITH LYRICS ♪', w / 2, 884);
}

function updateLyricDisplay() {
  if (!lyricTex) return;
  const meta = lyricMeta();
  let sig, mode = 'poster', line = -1, word = -1, settle = 1;
  if (npState.loaded && meta) {
    mode = 'karaoke';
    const prog = (npState.progressMs || 0) + (npState.isPlaying ? (performance.now() - npState.fetchedAt) : 0);
    const lines = meta.lines;
    for (let k = 0; k < lines.length; k++) { if (prog >= lines[k][0] * 1000) line = k; else break; }
    if (line >= 0) {
      const start = lines[line][0] * 1000;
      const end = (line + 1 < lines.length ? lines[line + 1][0] * 1000 : (npState.durationMs || start + 4000));
      const words = lines[line][1].split(/\s+/).filter(Boolean);
      const n = Math.max(1, words.length);
      const frac = Math.min(0.999, Math.max(0, (prog - start) / Math.max(1, end - start)));
      word = Math.min(n - 1, Math.floor(frac * n));
      const wStart = start + (word / n) * (end - start);
      settle = npState.isPlaying ? Math.min(1, Math.max(0, (prog - wStart) / 300)) : 1;
    }
    sig = ['k', npState.trackId, line, word, Math.round(settle * 4), npState.isPlaying ? 1 : 0].join(':');
  } else if (npState.loaded) {
    mode = 'song';
    sig = 'song:' + npState.trackId;
  } else {
    sig = 'poster';
  }
  lyricView.mode = mode; lyricView.line = line; lyricView.word = word; lyricView.settle = settle;
  if (sig !== lyricView.sig) {
    lyricView.sig = sig;
    paintLyric(lyricTex.userData.ctx);
    lyricTex.needsUpdate = true;
  }
}

/* Bridge link for playback state + the speaker's own buttons. Same
   home-network path as the side panel; every failure is silent. */
const BRIDGE_BASES = ['http://AIs-Mac-Studio.local:8377', 'http://192.168.4.57:8377'];
let bridgeBase = null;
async function bridgeFetch(path, opts = {}, timeout = 2500) {
  const bases = bridgeBase ? [bridgeBase].concat(BRIDGE_BASES.filter(b => b !== bridgeBase)) : BRIDGE_BASES;
  for (const b of bases) {
    try {
      const ctl = new AbortController();
      const to = setTimeout(() => ctl.abort(), timeout);
      const r = await fetch(b + path, Object.assign({}, opts, { signal: ctl.signal }));
      clearTimeout(to);
      if (r) { bridgeBase = b; return r; }
    } catch (e) { /* not at home / not allowed - stay silent */ }
  }
  return null;
}
async function pollNowPlaying() {
  const r = await bridgeFetch('/spotify/now-playing');
  if (!r || !r.ok) {
    npFailCount++;
    if (npFailCount >= 3 && npState.loaded) npState = { loaded: false, isPlaying: false, trackId: null, name: null, artists: null, progressMs: null, durationMs: null, fetchedAt: 0 };
    return;
  }
  try {
    const d = await r.json();
    npFailCount = 0;
    npState = { loaded: !!d.loaded, isPlaying: !!d.isPlaying, trackId: d.trackId || null, name: d.name || null, artists: d.artists || null, progressMs: d.progressMs, durationMs: d.durationMs, fetchedAt: performance.now() };
  } catch (e) { /* keep the last good state */ }
}
setInterval(() => { if (!document.hidden) pollNowPlaying(); }, 5000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) pollNowPlaying(); });
pollNowPlaying();

async function speakerControl(action) {
  const btn = speakerButtons[action];
  if (btn) btn.userData.pressT = 1;
  const act = action === 'playpause' ? (npState.isPlaying ? 'pause' : 'play') : action;
  const r = await bridgeFetch('/api/spotify/control', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: act }) });
  if (r) setTimeout(pollNowPlaying, 700);
}

/* ================= the speaker's music browser (Dec 29, 2026) =================
   Click the Marshall and it opens up like the gaming kiosk: the camera
   zooms in and this curated shelf appears. The albums are PRE-DECIDED
   in SPEAKER_ALBUMS below, built only from the bridge's two allowlisted
   playlists (Vihaan's Vinyl + Tournament Calm) - no search, no free
   browsing of Spotify. To change the shelf, edit SPEAKER_ALBUMS.
   A tap sends Harry the play request through the normal chat path, so
   the Studio-device routing and the allowlist rules apply unchanged. */
const SPEAKER_ALBUMS = [
  { genre: '🎬 Movie Hits', tracks: [
    { id: '1WkMMavIMc4JZ8cfMmxHkI', play: "CAN'T STOP THE FEELING!", by: 'Justin Timberlake', label: "Can't Stop the Feeling!", from: 'Trolls' },
    { id: '1N3dZ7TTWO6VcD4Y3hHYLZ', play: 'Try Everything', by: 'Shakira', label: 'Try Everything', from: 'Zootopia' },
    { id: '0RoA7ObU6phWpqhlC9zH4Z', play: 'A Million Dreams', by: 'The Greatest Showman Cast', label: 'A Million Dreams', from: 'The Greatest Showman' },
    { id: '2stkLJ0JNcXkIRDNF3ld6c', play: "You've Got a Friend in Me", by: 'Randy Newman', label: "You've Got a Friend in Me", from: 'Toy Story' },
  ] },
  { genre: '😄 Happy Pop', tracks: [
    { id: '60nZcImufyMA1MKQY3dcCH', play: 'Happy', by: 'Pharrell Williams', label: 'Happy', from: 'Despicable Me 2' },
    { id: '6F5c58TMEs1byxUstkzVeM', play: 'Roar', by: 'Katy Perry', label: 'Roar', from: 'Pop star power' },
    { id: '5Hroj5K7vLpIG4FNCRIjbP', play: 'Best Day Of My Life', by: 'American Authors', label: 'Best Day Of My Life', from: 'Feel-good pop' },
    { id: '7l1qvxWjxcKpB9PCtBuTbU', play: 'Count on Me', by: 'Bruno Mars', label: 'Count on Me', from: 'Friends forever' },
  ] },
  { genre: '🏆 Tournament Calm', tracks: [
    { id: '3weNRklVDqb4Rr5MhKBR3D', play: 'Nuvole Bianche', by: 'Ludovico Einaudi', label: 'Nuvole Bianche', from: 'Piano calm' },
    { id: '1BncfTJAWxrsxyT9culBrj', play: 'Experience', by: 'Ludovico Einaudi', label: 'Experience', from: 'Piano + strings' },
    { id: '5u5aVJKjSMJr4zesMPz7bL', play: 'Clair de Lune', by: 'Claude Debussy', label: 'Clair de Lune', from: 'Moonlight piano' },
    { id: '5OPT7l9b5SMwfTQgLPoNl7', play: 'Gymnopédie No. 1', by: 'Erik Satie', label: 'Gymnopédie No. 1', from: 'Slow piano' },
    { id: '1VNvsvEsUpuUCbHpVop1vo', play: 'Nocturne Op. 9 No. 2', by: 'Frédéric Chopin', label: 'Nocturne Op. 9 No. 2', from: 'Chopin piano' },
    { id: '2UZZtkoLOg7IHxeTAdPFvd', play: 'Weightless Part 1', by: 'Marconi Union', label: 'Weightless', from: 'Deep calm' },
    { id: '4ZknuVR2jOpMOcfwWpsuEr', play: 'An Ending (Ascent)', by: 'Brian Eno', label: 'An Ending (Ascent)', from: 'Space calm' },
    { id: '6Xajr512QEGAZ20bqAWkyT', play: 'Near Light', by: 'Ólafur Arnalds', label: 'Near Light', from: 'Gentle strings' },
    { id: '5626KdflSKfeDK7RJQfSrE', play: 'Says', by: 'Nils Frahm', label: 'Says', from: 'Piano waves' },
    { id: '712Pm7DCa8lL8dGZ7LdXQS', play: 'Canon in D Major', by: 'Johann Pachelbel', label: 'Pachelbel Canon', from: 'Orchestra calm' },
  ] },
];
function speakerPlayTrack(track) {
  bridgeFetch('/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message: 'Play ' + track.play + ' by ' + track.by, history: [], buildMode: false, page: 'world-speaker' }) })
    .then(() => { setTimeout(pollNowPlaying, 900); setTimeout(pollNowPlaying, 2400); });
}
function updateSpeakerBrowserNow() {
  const el = document.getElementById('spb-now');
  if (!el) return;
  if (npState.loaded && npState.name) {
    const meta = lyricMeta();
    el.textContent = '🔊 Now playing: ' + npState.name + (npState.artists ? ' — ' + npState.artists : '') + (meta ? ' · 🎤 words are in my book!' : ' · 🎵 no words in my book for this one');
  } else {
    el.textContent = 'Nothing playing right now — tap a song! 🎵';
  }
  document.querySelectorAll('#spb-albums .spb-row').forEach((row) => {
    row.classList.toggle('playing', !!npState.trackId && row.dataset.trackId === npState.trackId);
  });
  const pp = document.getElementById('spb-play');
  if (pp) pp.textContent = npState.isPlaying ? '⏸' : '▶️';
}
(function buildSpeakerBrowser() {
  const wrap = document.getElementById('spb-albums');
  if (!wrap) return;
  for (const album of SPEAKER_ALBUMS) {
    const h = document.createElement('div'); h.className = 'spb-genre'; h.textContent = album.genre; wrap.appendChild(h);
    for (const track of album.tracks) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'spb-row'; b.dataset.trackId = track.id;
      const main = document.createElement('span'); main.className = 'spb-row-main';
      main.textContent = track.label + ((window.WORLD_LYRICS || {})[track.id] ? '  🎤' : '');
      const sub = document.createElement('span'); sub.className = 'spb-row-sub';
      sub.textContent = track.by + ' · ' + track.from;
      const go = document.createElement('span'); go.className = 'spb-row-go'; go.textContent = '▶';
      b.append(main, sub, go);
      b.addEventListener('click', () => speakerPlayTrack(track));
      wrap.appendChild(b);
    }
  }
  document.getElementById('spb-close')?.addEventListener('click', () => setMode('home'));
  document.getElementById('spb-prev')?.addEventListener('click', () => speakerControl('previous'));
  document.getElementById('spb-next')?.addEventListener('click', () => speakerControl('next'));
  document.getElementById('spb-play')?.addEventListener('click', () => speakerControl('playpause'));
  setInterval(() => { if (state.mode === 'speaker') updateSpeakerBrowserNow(); }, 1500);
})();

/* ================= realistic fish + living tank (Dec 29, 2026) =================
   Built from the realism checklist (the Dec 24 reel's twelve rendering
   words + the Nov 27 Three.js analysis), scoped to the tank:
   - BODY: true fish silhouettes - a ring-built body on a real profile
     (pointed snout, deep flank, narrow peduncle), forked tail, dorsal /
     anal / pectoral fins, glossy eyes; distinct species, not recolours.
   - MOTION: spine undulation in the vertex shader (the wave travels
     head-to-tail and grows toward the tail), tail-beat tied to speed,
     banking into turns, curved wander paths at varied depths, and
     dart-and-glide bursts. A cardinal-tetra school swims boids-lite.
   - SURFACE: per-vertex gradient + pattern colours, clearcoat scale
     sheen, fresnel sheen and a touch of iridescence (physical material).
   - WATER/LIGHT: procedural caustics rippling over the gravel and a
     matching shimmer across the fish, soft blob shadows on the gravel
     (the scene shadow map is static by design, so fish shadows are
     faked inside the tank), rising wobbling bubbles, swaying plants.
   Everything stays INSIDE the tank - the fish remain the room's one
   sanctioned motion (Nishant's explicit exception). */

const aqTimeU = { value: 0 };
const aquariumBubbles = [];
const aqBlobGeo = new THREE.CircleGeometry(0.5, 20); aqBlobGeo.rotateX(-Math.PI / 2);
const sstep = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
const clampN = (v, a, b) => Math.min(b, Math.max(a, v));

const CAUSTIC_GLSL = `
float aqCaustic(vec2 p, float t) {
  vec2 i = p; float c = 1.0; const float inten = 0.005;
  for (int n = 0; n < 3; n++) {
    float tt = t * (1.0 - (3.5 / float(n + 1)));
    i = p + vec2(cos(tt - i.x) + sin(tt + i.y), sin(tt - i.y) + cos(tt + i.x));
    c += 1.0 / length(vec2(p.x / (sin(i.x + tt) / inten), p.y / (cos(i.y + tt) / inten)));
  }
  c /= 3.0; c = 1.17 - pow(c, 1.4);
  return pow(abs(c), 7.0);
}`;

/* Vertex-shader swim: lateral spine wave driven by the aBend attribute
   (0 at the nose, 1 at the peduncle, >1 out on the tail fin), plus an
   optional caustic shimmer folded into the emissive term. */
function applySwim(mat, U, causticAmt) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uSwimT = U.uSwimT; sh.uniforms.uSwimAmp = U.uSwimAmp; sh.uniforms.uCausticT = U.uCausticT;
    sh.vertexShader = ('attribute float aBend;\nuniform float uSwimT;\nuniform float uSwimAmp;\nvarying vec3 vAqWorld;\n' + sh.vertexShader)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        {
          float bendW = pow(clamp(aBend, 0.0, 1.6), 1.35);
          float sway = sin(uSwimT - aBend * 2.7) * uSwimAmp * bendW;
          transformed.z += sway;
          transformed.x -= abs(sway) * 0.18 * aBend;
        }`)
      .replace('#include <project_vertex>', `vAqWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
        #include <project_vertex>`);
    if (causticAmt > 0) {
      sh.fragmentShader = ('uniform float uCausticT;\nvarying vec3 vAqWorld;\n' + CAUSTIC_GLSL + '\n' + sh.fragmentShader)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          {
            float ca = clamp(aqCaustic(vAqWorld.xz * 5.0 + vec2(0.31, 0.77), uCausticT), 0.0, 1.2); // aqCaustic spikes astronomically at world scale - unclamped it blew every fish out to white (Dec 29 fix)
            totalEmissiveRadiance += vec3(0.45, 0.72, 0.78) * ca * ${causticAmt.toFixed(3)};
          }`);
    } else {
      sh.fragmentShader = 'varying vec3 vAqWorld;\n' + sh.fragmentShader;
    }
  };
  mat.customProgramCacheKey = () => 'aqswim' + causticAmt;
  return mat;
}

/* Gentle plant sway in the vertex shader (aBend = height fraction). */
function applySway(mat, U) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uSwayT = U.uSwayT; sh.uniforms.uSwayPh = U.uSwayPh;
    sh.vertexShader = ('attribute float aBend;\nuniform float uSwayT;\nuniform float uSwayPh;\n' + sh.vertexShader)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        transformed.x += sin(uSwayT * 0.85 + uSwayPh + aBend * 1.7) * 0.05 * aBend * aBend;
        transformed.z += cos(uSwayT * 0.62 + uSwayPh * 1.7 + aBend * 1.2) * 0.032 * aBend * aBend;`);
  };
  mat.customProgramCacheKey = () => 'aqsway';
  return mat;
}

/* ---- body profile: [t along body, half-depth factor, half-width factor] ---- */
const FISH_PROFILE = [[0, 0.04, 0.06], [0.05, 0.36, 0.30], [0.14, 0.68, 0.52], [0.26, 0.92, 0.70], [0.38, 1.0, 0.80], [0.52, 0.95, 0.76], [0.66, 0.78, 0.60], [0.78, 0.55, 0.42], [0.88, 0.33, 0.27], [0.95, 0.20, 0.18], [1, 0.13, 0.13]];
function profileAt(t) {
  for (let i = 1; i < FISH_PROFILE.length; i++) {
    if (t <= FISH_PROFILE[i][0]) {
      const p = FISH_PROFILE[i - 1], q = FISH_PROFILE[i], f = (t - p[0]) / Math.max(1e-5, q[0] - p[0]);
      return [p[1] + (q[1] - p[1]) * f, p[2] + (q[2] - p[2]) * f];
    }
  }
  return [0.13, 0.13];
}

function fishBodyGeometry(spec) {
  const L = spec.len, HD = L * spec.depth / 2, HW = L * spec.width / 2;
  const NR = 30, NS = 12;
  const positions = [], colors = [], bends = [], idx = [];
  const cTop = new THREE.Color(spec.top), cFlank = new THREE.Color(spec.flank), cBelly = new THREE.Color(spec.belly), tmp = new THREE.Color();
  for (let r = 0; r <= NR; r++) {
    const t = r / NR, [pd, pw] = profileAt(t);
    const hd = Math.max(0.0016, pd * HD), hw = Math.max(0.0016, pw * HW);
    const x = L * (0.5 - t);
    for (let s = 0; s <= NS; s++) {
      const a = (s / NS) * Math.PI * 2;
      positions.push(x, Math.sin(a) * hd, Math.cos(a) * hw);
      const f = 0.5 + 0.5 * Math.sin(a); // 1 = top, 0 = belly
      if (f > 0.5) tmp.copy(cFlank).lerp(cTop, (f - 0.5) * 2); else tmp.copy(cBelly).lerp(cFlank, f * 2);
      if (spec.colorAt) spec.colorAt(t, f, tmp);
      colors.push(tmp.r, tmp.g, tmp.b);
      bends.push(t);
    }
  }
  for (let r = 0; r < NR; r++) for (let s = 0; s < NS; s++) {
    const a = r * (NS + 1) + s, b = a + NS + 1;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.setAttribute('aBend', new THREE.Float32BufferAttribute(bends, 1));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function shapeGeoFrom(pts) {
  const sh = new THREE.Shape();
  sh.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) sh.lineTo(pts[i][0], pts[i][1]);
  sh.closePath();
  return new THREE.ShapeGeometry(sh, 4);
}

/* Merge simple geometries into one, stamping aBend + a flat colour per part. */
function mergeGeos(list) {
  let total = 0;
  const parts = list.map((it) => {
    let g = it.geo.index ? it.geo.toNonIndexed() : it.geo.clone();
    if (it.matrix) g.applyMatrix4(it.matrix);
    total += g.attributes.position.count;
    return { g, it };
  });
  const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), col = new Float32Array(total * 3), bend = new Float32Array(total);
  let o = 0;
  for (const { g, it } of parts) {
    const n = g.attributes.position.count;
    pos.set(g.attributes.position.array, o * 3);
    if (g.attributes.normal) nor.set(g.attributes.normal.array, o * 3);
    const cc = new THREE.Color(it.color == null ? 0xffffff : it.color);
    for (let i = 0; i < n; i++) {
      const px = g.attributes.position.getX(i), py = g.attributes.position.getY(i);
      bend[o + i] = typeof it.bend === 'function' ? it.bend(px, py) : (it.bend || 0);
      col[(o + i) * 3] = cc.r; col[(o + i) * 3 + 1] = cc.g; col[(o + i) * 3 + 2] = cc.b;
    }
    o += n;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.setAttribute('aBend', new THREE.BufferAttribute(bend, 1));
  return out;
}

function fishFinGeometry(spec) {
  const L = spec.len, HD = L * spec.depth / 2, HW = L * spec.width / 2;
  const X = (t) => L * (0.5 - t);
  const bendFromX = (x) => 0.5 - x / L;
  const parts = [];
  // forked tail (fork 0 = rounded fan, 1 = deep swallow fork)
  const tl = L * (spec.tailLen || 0.30), th = HD * (spec.tailH || 1.05), fork = spec.fork == null ? 0.45 : spec.fork;
  parts.push({
    geo: shapeGeoFrom([[-L / 2 + 0.012, HD * 0.10], [-L / 2 - tl * 0.45, th * 0.62], [-L / 2 - tl, th], [-L / 2 - tl * (1 - fork * 0.38), 0], [-L / 2 - tl, -th], [-L / 2 - tl * 0.45, -th * 0.62], [-L / 2 + 0.012, -HD * 0.10]]),
    bend: (x) => 1 + Math.max(0, -L / 2 - x) / L * 0.55, color: spec.tailColor == null ? spec.fin : spec.tailColor,
  });
  const dPts = (spec.dorsal || [[0.30, 0.86], [0.40, 1.50], [0.55, 1.34], [0.66, 0.72]]).map(([t, k]) => [X(t), HD * k]);
  parts.push({ geo: shapeGeoFrom(dPts), bend: (x) => bendFromX(x), color: spec.fin });
  const aPts = (spec.anal || [[0.62, -0.70], [0.72, -1.18], [0.82, -0.60]]).map(([t, k]) => [X(t), HD * k]);
  parts.push({ geo: shapeGeoFrom(aPts), bend: (x) => bendFromX(x), color: spec.fin });
  // pectoral fans, swept back and tilted out of the flank
  for (const sgn of [1, -1]) {
    const pg = shapeGeoFrom([[0, 0], [-L * 0.16, -HD * 0.30], [-L * 0.05, -HD * 0.52], [L * 0.03, -HD * 0.18]]);
    const m = new THREE.Matrix4().makeRotationY(sgn * 0.85);
    m.premultiply(new THREE.Matrix4().makeRotationX(sgn * 0.45));
    m.setPosition(X(0.30), -HD * 0.18, sgn * HW * 0.82);
    parts.push({ geo: pg, matrix: m, bend: 0.16, color: spec.fin });
  }
  return mergeGeos(parts);
}

const bandPaint = (bands) => (t, f, out) => {
  for (const [t0, t1, col, edge] of bands) {
    if (t >= t0 && t <= t1) { if (edge != null && (t - t0 < 0.016 || t1 - t < 0.016)) out.set(edge); else out.set(col); }
  }
};
const FISH_SPECIES = {
  clown: { len: 0.30, depth: 0.34, width: 0.15, top: 0xd95400, flank: 0xff6d00, belly: 0xff9e45, fin: 0xff6d00, cruise: 0.13, yBand: [0.52, 0.74],
    colorAt: bandPaint([[0.10, 0.22, 0xf7f3ea, 0x2a2a2e], [0.47, 0.60, 0xf7f3ea, 0x2a2a2e], [0.82, 0.90, 0xf7f3ea, 0x2a2a2e]]) },
  tang: { len: 0.34, depth: 0.36, width: 0.13, top: 0x101f5e, flank: 0x0f3fe0, belly: 0x6f9bee, fin: 0x0f3fe0, tailColor: 0xffc400, cruise: 0.15, yBand: [0.50, 0.80],
    colorAt: (t, f, out) => { if (f > 0.64) out.lerp(new THREE.Color(0x0d1330), (f - 0.64) / 0.36 * 0.75); } },
  yellow: { len: 0.30, depth: 0.42, width: 0.11, top: 0xeaa800, flank: 0xffd400, belly: 0xffe14d, fin: 0xffd400, cruise: 0.12, yBand: [0.52, 0.80] },
  angel: { len: 0.27, depth: 0.52, width: 0.09, top: 0x7d8590, flank: 0xbfc5cf, belly: 0xe6e9ee, fin: 0x8b95a1, cruise: 0.085, turn: 1.3, beat: 0.8, tailLen: 0.18, tailH: 0.7, fork: 0.15,
    dorsal: [[0.24, 0.80], [0.34, 1.75], [0.52, 1.50], [0.64, 0.70]], anal: [[0.55, -0.65], [0.66, -1.60], [0.80, -0.55]], yBand: [0.50, 0.72],
    colorAt: bandPaint([[0.16, 0.21, 0x5a6572], [0.36, 0.42, 0x5a6572], [0.56, 0.62, 0x5a6572], [0.78, 0.83, 0x5a6572]]) },
  firefish: { len: 0.26, depth: 0.30, width: 0.11, top: 0xe8e0cc, flank: 0xf2ede2, belly: 0xfaf6ec, fin: 0xe8541e, tailColor: 0xe8541e, cruise: 0.10, yBand: [0.44, 0.58],
    dorsal: [[0.16, 0.70], [0.20, 2.10], [0.26, 0.90], [0.50, 1.00], [0.62, 0.65]],
    colorAt: (t, f, out) => { out.lerp(new THREE.Color(0xd63c14), sstep(0.45, 0.95, t) * 0.9); } },
  anthias: { len: 0.24, depth: 0.33, width: 0.13, top: 0xc2187a, flank: 0xe84393, belly: 0xf7a8c4, fin: 0xd6336c, tailColor: 0xd6336c, fork: 0.62, cruise: 0.16, yBand: [0.56, 0.82] },
  chromis: { len: 0.22, depth: 0.34, width: 0.13, top: 0x1f9e8a, flank: 0x35c4a8, belly: 0xbfeee2, fin: 0x35c4a8, sheen: 0x9fffe8, irid: 0.5, cruise: 0.17, yBand: [0.58, 0.84] },
  tetra: { len: 0.13, depth: 0.30, width: 0.12, top: 0x9fb6c9, flank: 0xd7dee6, belly: 0xe8ecf0, fin: 0xcfd8e0, tailColor: 0xd92b20, cruise: 0.13,
    colorAt: (t, f, out) => { if (Math.abs(f - 0.60) < 0.085) out.set(0x7fd4ff); if (t > 0.52 && f < 0.52) out.set(0xd92b20); } },
};

function pickAqTarget(yBand) {
  const yb = yBand || [0.46, 0.84];
  return new THREE.Vector3(rr(AQ.x0 + 0.32, AQ.x1 - 0.32), rr(yb[0], yb[1]), rr(AQ.zC - 0.20, AQ.zC + 0.20));
}

function makeRealFish(spec, sx, sy, sz) {
  const g = new THREE.Group();
  const inner = new THREE.Group();
  g.add(inner);
  const U = { uSwimT: { value: rr(0, 10) }, uSwimAmp: { value: 0.02 }, uCausticT: aqTimeU };
  const bodyMat = applySwim(new THREE.MeshPhysicalMaterial({
    vertexColors: true, roughness: 0.38, metalness: 0.05,
    clearcoat: 0.55, clearcoatRoughness: 0.5,
    sheen: 0.7, sheenRoughness: 0.45, sheenColor: new THREE.Color(spec.sheen == null ? 0xbfd9ff : spec.sheen),
    iridescence: spec.irid == null ? 0.32 : spec.irid, iridescenceIOR: 1.28,
  }), U, 0.15);
  const body = new THREE.Mesh(fishBodyGeometry(spec), bodyMat);
  body.castShadow = false; body.receiveShadow = false;
  inner.add(body);
  const finMat = applySwim(new THREE.MeshPhysicalMaterial({
    vertexColors: true, roughness: 0.42, metalness: 0, transparent: true, opacity: 0.82,
    side: THREE.DoubleSide, clearcoat: 0.3, sheen: 0.5, sheenColor: new THREE.Color(0xd8ecff),
  }), U, 0.10);
  const fins = new THREE.Mesh(fishFinGeometry(spec), finMat);
  fins.castShadow = false; fins.receiveShadow = false;
  inner.add(fins);
  const eyeM = new THREE.MeshPhysicalMaterial({ color: 0x0a0a0c, roughness: 0.12, clearcoat: 1 });
  const [epd, epw] = profileAt(0.13);
  for (const sgn of [1, -1]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(spec.len * 0.022 + 0.0026, 10, 8), eyeM);
    e.position.set(spec.len * 0.37, spec.len * spec.depth * 0.5 * epd * 0.30, sgn * spec.len * spec.width * 0.5 * epw * 0.97);
    e.castShadow = false;
    inner.add(e);
  }
  const blob = new THREE.Mesh(aqBlobGeo, new THREE.MeshBasicMaterial({ color: 0x06130f, transparent: true, opacity: 0.16, depthWrite: false }));
  blob.position.set(sx, AQ.standTop + 0.074, sz);
  blob.castShadow = false;
  scene.add(blob);
  g.position.set(sx, sy, sz);
  scene.add(g);
  const F = {
    g, inner, U, spec, blob, pos: g.position,
    yaw: rr(0, Math.PI * 2), pitch: 0, roll: 0, speed: spec.cruise * 0.7,
    cruise: spec.cruise, phase: U.uSwimT.value,
    target: pickAqTarget(spec.yBand), state: 'cruise', stateT: rr(2, 5), school: null, offset: null,
  };
  aquariumFish.push(F);
  return F;
}

function spawnFish(name, x, y, z) { return makeRealFish(FISH_SPECIES[name], x, y, z); }

/* The tetra school: one wandering anchor, members boids-lite around it. */
const aqSchool = { pos: new THREE.Vector3(5.6, 0.66, -3.92), yaw: 0.6, speed: 0.12, cruise: 0.13, target: new THREE.Vector3(6.6, 0.62, -3.85), stateT: 4, members: [] };
function spawnSchool() {
  const offs = [[0, 0, 0], [0.13, 0.02, 0.04], [-0.12, 0.015, -0.03], [0.07, -0.035, -0.06], [-0.06, 0.04, 0.06], [0.02, -0.015, 0.10], [-0.02, -0.04, -0.09]];
  for (const o of offs) {
    const F = makeRealFish(FISH_SPECIES.tetra, aqSchool.pos.x + o[0], aqSchool.pos.y + o[1], aqSchool.pos.z + o[2]);
    F.school = aqSchool; F.offset = new THREE.Vector3(o[0], o[1], o[2]);
    aqSchool.members.push(F);
  }
}

/* One swim step: steer toward f.target, advance, pose the body.
   Works for solo fish (f.pos is the group position) and the school anchor. */
function swimStep(f, dt) {
  const p = f.pos;
  const dx = f.target.x - p.x, dy = f.target.y - p.y, dz = f.target.z - p.z;
  const dist = Math.hypot(dx, dy, dz);
  f.stateT -= dt;
  if (!f.school && (dist < 0.24 || f.stateT <= 0)) {
    const r = Math.random();
    if (r < 0.16) { f.state = 'dart'; f.stateT = rr(0.5, 0.9); }
    else if (r < 0.38) { f.state = 'glide'; f.stateT = rr(1.2, 2.4); }
    else { f.state = 'cruise'; f.stateT = rr(2.5, 5.0); }
    f.target = pickAqTarget(f.spec ? f.spec.yBand : [0.55, 0.78]);
  }
  const wantYaw = Math.atan2(-dz, dx);
  let dyaw = Math.atan2(Math.sin(wantYaw - f.yaw), Math.cos(wantYaw - f.yaw));
  const turnRate = (f.spec && f.spec.turn) || 1.9;
  const turn = clampN(dyaw, -turnRate * dt, turnRate * dt);
  f.yaw += turn;
  f.yaw = Math.atan2(Math.sin(f.yaw), Math.cos(f.yaw)); // keep yaw wrapped
  const yawRate = dt > 0 ? turn / dt : 0;
  const speedMul = f.state === 'dart' ? 2.3 : f.state === 'glide' ? 0.5 : 1;
  f.speed += (f.cruise * speedMul - f.speed) * Math.min(1, dt * (f.state === 'dart' ? 3.5 : 1.6));
  if (!(f.speed > 0.02)) f.speed = 0.02; // speed can never flip sign
  p.x += Math.cos(f.yaw) * f.speed * dt;
  p.z += -Math.sin(f.yaw) * f.speed * dt;
  p.y += clampN(dy * 1.5, -1, 1) * f.speed * 0.55 * dt;
  p.y = clampN(p.y, 0.43, 0.86);
  const vy = clampN(dy * 1.5, -1, 1) * f.speed * 0.55;
  const wantPitch = clampN(Math.atan2(vy, Math.max(0.05, f.speed)) * 0.55, -0.38, 0.38);
  f.pitch += (wantPitch - (f.pitch || 0)) * Math.min(1, dt * 5);
  const wantRoll = clampN(-yawRate * 0.16 * (f.speed / Math.max(0.05, f.cruise)), -0.45, 0.45);
  f.roll += (wantRoll - (f.roll || 0)) * Math.min(1, dt * 4);
  if (f.g) {
    f.g.rotation.y = f.yaw;
    f.inner.rotation.z = f.pitch;
    f.inner.rotation.x = f.roll;
    const freq = (1.1 + f.speed * 7.5) * ((f.spec && f.spec.beat) || 1);
    f.phase += dt * freq * 2.2;
    f.U.uSwimT.value = f.phase;
    f.U.uSwimAmp.value = f.spec.len * 0.11 * (0.45 + 0.75 * (f.speed / (f.cruise * 1.6)));
    f.blob.position.x = p.x; f.blob.position.z = p.z;
    const hgt = clampN((p.y - 0.42) / 0.44, 0, 1);
    f.blob.material.opacity = 0.20 - hgt * 0.10;
    const bs = 1 + hgt * 0.35;
    f.blob.scale.set(f.spec.len * 1.05 * bs, 1, f.spec.len * 0.40 * bs);
  }
}

const aqSchoolStep = { pos: aqSchool.pos, yaw: aqSchool.yaw, target: aqSchool.target, stateT: aqSchool.stateT, state: 'cruise', speed: aqSchool.speed, cruise: aqSchool.cruise, spec: null, g: null };
function updateAquarium(t, dt) {
  dt = Math.min(0.05, Math.max(0, dt)); // a single bad frame must never poison the school (Dec 29 fix)
  aqTimeU.value = t;
  // school anchor wanders; members chase their offset around it
  aqSchoolStep.yaw = aqSchool.yaw; aqSchoolStep.stateT = aqSchool.stateT;
  swimStep(aqSchoolStep, dt);
  aqSchool.yaw = aqSchoolStep.yaw; aqSchool.stateT = aqSchoolStep.stateT; aqSchool.speed = aqSchoolStep.speed;
  const cy = Math.cos(aqSchool.yaw), sy = Math.sin(aqSchool.yaw);
  for (const F of aqSchool.members) {
    const o = F.offset;
    F.target.set(
      aqSchool.pos.x + o.x * cy + o.z * sy,
      aqSchool.pos.y + o.y,
      aqSchool.pos.z - o.x * sy + o.z * cy,
    );
    // separation: nudge the target away from any too-close neighbour
    for (const O of aqSchool.members) {
      if (O === F) continue;
      const ddx = F.pos.x - O.pos.x, ddy = F.pos.y - O.pos.y, ddz = F.pos.z - O.pos.z;
      const d2 = ddx * ddx + ddy * ddy + ddz * ddz;
      if (d2 < 0.0064 && d2 > 1e-6) { const d = Math.sqrt(d2); F.target.x += ddx / d * 0.05; F.target.y += ddy / d * 0.05; F.target.z += ddz / d * 0.05; }
    }
    F.stateT = 99; // members never re-pick targets; the anchor leads
    swimStep(F, dt);
  }
  for (const f of aquariumFish) { if (!f.school) swimStep(f, dt); }
  for (const b of aquariumBubbles) {
    b.position.y += b.userData.v * dt;
    b.position.x = b.userData.x0 + Math.sin(t * 2.1 + b.userData.ph) * 0.012 * (0.4 + (b.position.y - 0.38) * 3.0);
    if (b.position.y > 0.885) b.position.y = 0.39;
  }
}

function buildAquariumAndSpeaker() {
  /* ——— the aquarium: a long low tank across the tatami bay ——— */
  const aq = new THREE.Group(); scene.add(aq);
  const cx = (AQ.x0 + AQ.x1) / 2, len = AQ.x1 - AQ.x0;
  box(len, AQ.standTop, AQ.depth + 0.06, std({ color: 0x14151a, roughness: 0.6 }), cx, AQ.standTop / 2, AQ.zC, aq);
  box(len - 0.06, 0.07, AQ.depth - 0.06, std({ color: 0xb59a68, roughness: 1 }), cx, AQ.standTop + 0.035, AQ.zC, aq);
  const waterH = AQ.top - AQ.standTop - 0.10;
  const water = box(len - 0.04, waterH, AQ.depth - 0.04, new THREE.MeshStandardMaterial({ color: 0x2f9e8f, transparent: true, opacity: 0.20, roughness: 0.15, metalness: 0 }), cx, AQ.standTop + 0.05 + waterH / 2, AQ.zC, aq);
  water.castShadow = false;
  /* Procedural caustics rippling over the gravel (Dec 29 fish pass) -
     the same pattern shimmers across the fish via applySwim. */
  const causticMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: aqTimeU },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: ('uniform float uTime; varying vec2 vUv;\n' + CAUSTIC_GLSL + '\nvoid main(){ float c = clamp(aqCaustic(vUv * vec2(11.0, 1.65) + vec2(0.31, 0.77), uTime * 0.55), 0.0, 1.5); gl_FragColor = vec4(vec3(0.55, 0.80, 0.85) * c * 0.50, c * 0.55); }'),
  });
  const caust = new THREE.Mesh(new THREE.PlaneGeometry(len - 0.10, AQ.depth - 0.08), causticMat);
  caust.rotation.x = -Math.PI / 2; caust.position.set(cx, AQ.standTop + 0.072, AQ.zC); caust.renderOrder = 2; caust.castShadow = false;
  aq.add(caust);
  /* Rising bubbles from two spots among the rocks and plants. */
  const bubbleMat = new THREE.MeshPhysicalMaterial({ color: 0xeaf7ff, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.5, clearcoat: 1 });
  const bubbleGeo = new THREE.SphereGeometry(1, 10, 8);
  for (let i = 0; i < 16; i++) {
    const src = i % 2 ? [6.88, -3.84] : [4.38, -3.80];
    const b = new THREE.Mesh(bubbleGeo, bubbleMat);
    b.scale.setScalar(rr(0.006, 0.014));
    b.position.set(src[0] + rr(-0.03, 0.03), rr(0.39, 0.87), src[1] + rr(-0.03, 0.03));
    b.userData = { v: rr(0.10, 0.19), x0: b.position.x, ph: rr(0, 6.28) };
    b.castShadow = false;
    aq.add(b); aquariumBubbles.push(b);
  }
  const glassMat = new THREE.MeshStandardMaterial({ color: 0xcfe8e2, transparent: true, opacity: 0.13, roughness: 0.05, metalness: 0.1 });
  const gh = AQ.top - AQ.standTop, gy = AQ.standTop + gh / 2;
  const glassF = box(len, gh, 0.02, glassMat, cx, gy, AQ.zC + AQ.depth / 2, aq); glassF.castShadow = false;
  const glassB = box(len, gh, 0.02, glassMat, cx, gy, AQ.zC - AQ.depth / 2, aq); glassB.castShadow = false;
  const glassL = box(0.02, gh, AQ.depth, glassMat, AQ.x0, gy, AQ.zC, aq); glassL.castShadow = false;
  const glassR = box(0.02, gh, AQ.depth, glassMat, AQ.x1, gy, AQ.zC, aq); glassR.castShadow = false;
  box(len + 0.06, 0.045, AQ.depth + 0.06, std({ color: 0x0b0b0e, roughness: 0.45, metalness: 0.2 }), cx, AQ.top + 0.02, AQ.zC, aq);
  const rockM = std({ color: 0x6f6a61, roughness: 0.95 });
  for (const [rx, rz, rs] of [[3.9, -3.85, 0.13], [4.6, -4.05, 0.09], [6.9, -3.8, 0.15], [7.4, -4.08, 0.10], [5.9, -4.1, 0.08]]) {
    const rock = add(new THREE.Mesh(new THREE.DodecahedronGeometry(rs, 0), rockM), aq);
    rock.position.set(rx, AQ.standTop + 0.07 + rs * 0.4, rz);
    rock.rotation.set(rx * 2.1, rz * 1.3, rx);
  }
  /* Swaying plant blades (tapered strips, vertex-shader sway). */
  const bladeGeometry = (h, w) => {
    const SEG = 4, pos = [], bend = [], idx = [];
    for (let r = 0; r <= SEG; r++) {
      const f = r / SEG, bw = w * (1 - f * 0.72);
      pos.push(-bw, f * h, Math.sin(f * Math.PI) * 0.018, bw, f * h, Math.sin(f * Math.PI) * 0.018);
      bend.push(f, f);
    }
    for (let r = 0; r < SEG; r++) { const a = r * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aBend', new THREE.Float32BufferAttribute(bend, 1));
    g.setIndex(idx); g.computeVertexNormals();
    return g;
  };
  const plantCols = [0x1f7a46, 0x2f9e5f];
  [[3.75, -4.1, 0.34], [4.35, -3.78, 0.26], [5.15, -4.12, 0.38], [6.35, -3.76, 0.28], [7.05, -4.12, 0.33], [7.6, -3.8, 0.24], [4.85, -4.14, 0.46], [5.75, -3.72, 0.44], [6.65, -4.14, 0.42]].forEach(([px, pz, ph], ci) => {
    const pm = applySway(std({ color: plantCols[ci % 2], roughness: 0.75, side: THREE.DoubleSide }), { uSwayT: aqTimeU, uSwayPh: { value: ci * 1.7 } });
    for (let b = -1; b <= 1; b++) {
      const blade = new THREE.Mesh(bladeGeometry(ph * (1 - Math.abs(b) * 0.18), 0.030), pm);
      blade.position.set(px + b * 0.055, AQ.standTop + 0.07, pz + (b % 2) * 0.03);
      blade.rotation.y = b * 0.5 + ci * 1.1;
      blade.castShadow = false;
      aq.add(blade);
    }
  });
  /* The new cast: distinct species at their own depths (Dec 29 fish pass). */
  spawnFish('clown', 4.6, 0.64, -3.95);
  spawnFish('clown', 5.15, 0.58, -3.80);
  spawnFish('tang', 6.6, 0.68, -3.90);
  spawnFish('yellow', 4.2, 0.72, -4.05);
  spawnFish('angel', 7.2, 0.62, -3.95);
  spawnFish('firefish', 5.6, 0.50, -4.08);
  spawnFish('anthias', 6.1, 0.78, -3.78);
  spawnFish('chromis', 4.9, 0.80, -3.88);
  spawnSchool();

  /* ——— the lyric speaker, on top of the tank (items 2/4/8) ——— */
  lyricTex = canvasTex(1536, 1536, (g) => { paintLyric(g); });
  const lyricSpeaker = new THREE.Group();
  lyricSpeaker.position.set(5.78, AQ.top + 0.04, AQ.zC);
  scene.add(lyricSpeaker);
  box(1.98, 0.10, 0.62, std({ color: 0x17181c, roughness: 0.55 }), 0, 0.05, 0, lyricSpeaker);
  /* The lyric speaker, rebuilt as a MARSHALL (Dec 29, 2026 - Nishant's
     direction change: "just make it like Marshall black version and
     bigger"). Matte black tolex cabinet, brass trim, knobs and badge,
     the lyric display as its black front face, brass-ringed transport
     buttons along the face's lower edge. It keeps the bigger size from
     the glass pass - a feature on the tank, readable from the wide
     view. (The transparent Cotodama build was dropped at his word; a
     click on the cabinet zooms into the music browser.) */
  const SB = { w: 1.72, h: 1.52, d: 0.46, cy: 0.86 };
  const brassM = std({ color: 0xc9a24a, roughness: 0.32, metalness: 0.85 });
  const tolexTex = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#17140f'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 5200; i++) {
      g.fillStyle = Math.random() < 0.5 ? 'rgba(255,235,200,0.05)' : 'rgba(0,0,0,0.16)';
      g.fillRect(Math.random() * w, Math.random() * h, 1.6, 1.6);
    }
  });
  tolexTex.wrapS = tolexTex.wrapT = THREE.RepeatWrapping; tolexTex.repeat.set(2, 2);
  const tolexM = std({ map: tolexTex, color: 0x9a927f, roughness: 0.94 });
  const cabinet = rbox(SB.w, SB.h, SB.d, 0.035, tolexM, 0, SB.cy, 0, lyricSpeaker);
  cabinet.castShadow = false;
  speakerZoomHit.push(cabinet);
  // the black lyric face, framed in brass
  const spkFace = plane(1.36, 1.32, basic({ map: lyricTex, toneMapped: false }), 0, 0.94, SB.d / 2 + 0.006, lyricSpeaker);
  spkFace.castShadow = false;
  speakerZoomHit.push(spkFace);
  box(1.44, 0.035, 0.02, brassM, 0, 0.94 + 0.66, SB.d / 2 + 0.004, lyricSpeaker).castShadow = false;
  box(1.44, 0.035, 0.02, brassM, 0, 0.94 - 0.66, SB.d / 2 + 0.004, lyricSpeaker).castShadow = false;
  box(0.035, 1.36, 0.02, brassM, -0.697, 0.94, SB.d / 2 + 0.004, lyricSpeaker).castShadow = false;
  box(0.035, 1.36, 0.02, brassM, 0.697, 0.94, SB.d / 2 + 0.004, lyricSpeaker).castShadow = false;
  // brass strip + script badge along the bottom of the cabinet
  box(1.50, 0.075, 0.02, brassM, 0, 0.145, SB.d / 2 + 0.002, lyricSpeaker).castShadow = false;
  const badgeTex = canvasTex(512, 96, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.font = 'italic 700 62px "Brush Script MT", "Segoe Script", cursive';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#2a1f08'; g.fillText('Vihaan', w / 2, h / 2 + 2);
  });
  const badge = plane(0.46, 0.086, basic({ map: badgeTex, transparent: true, toneMapped: false }), 0, 0.145, SB.d / 2 + 0.014, lyricSpeaker);
  badge.castShadow = false;
  // brass knobs along the top, like the real amp's control row
  for (const kx of [-0.52, 0, 0.52]) {
    const knob = cyl(0.048, 0.052, 0.04, brassM, kx, SB.cy + SB.h / 2 + 0.02, 0.08, lyricSpeaker, 20);
    knob.castShadow = false;
    box(0.008, 0.012, 0.03, std({ color: 0x111111, roughness: 0.5 }), kx, SB.cy + SB.h / 2 + 0.042, 0.08, lyricSpeaker).castShadow = false;
  }
  const spkGlow = new THREE.PointLight(0xffe2b0, 1.4, 3.8, 2); spkGlow.position.set(0, 0.95, 1.0); lyricSpeaker.add(spkGlow);
  // The speaker's own transport buttons: brass-ringed discs along the
  // face's lower edge, wired to the bridge (same control endpoint).
  const paintBtnGlyph = (g, kind, playing) => {
    g.clearRect(0, 0, 128, 128);
    g.beginPath(); g.arc(64, 64, 55, 0, Math.PI * 2);
    g.fillStyle = 'rgba(14,12,10,0.92)'; g.fill();
    g.lineWidth = 5; g.strokeStyle = 'rgba(216,178,92,0.98)'; g.stroke();
    g.fillStyle = '#e8c87a';
    const tri = (cx2, dir) => { g.beginPath(); g.moveTo(cx2 - 12 * dir, 44); g.lineTo(cx2 - 12 * dir, 84); g.lineTo(cx2 + 17 * dir, 64); g.closePath(); g.fill(); };
    if (kind === 'next') { tri(56, 1); g.fillRect(80, 44, 8, 40); }
    else if (kind === 'previous') { tri(72, -1); g.fillRect(40, 44, 8, 40); }
    // The middle button shows what a press will do: a pause while
    // music plays, a play triangle while it is stopped (Dec 29 fix).
    else if (playing) { g.fillRect(46, 42, 13, 44); g.fillRect(69, 42, 13, 44); }
    else { tri(60, 1); }
  };
  paintBtnGlyphRef = paintBtnGlyph;
  const mkBtn = (kind, x) => {
    const tex = canvasTex(128, 128, (g) => { paintBtnGlyph(g, kind, false); });
    if (kind === 'playpause') playpauseTex = tex;
    const m = new THREE.Mesh(new THREE.CircleGeometry(0.07, 28), new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false }));
    m.position.set(x, 0.26, SB.d / 2 + 0.035);
    m.userData.speakerAction = kind;
    m.userData.pressT = 0;
    lyricSpeaker.add(m);
    speakerHit.push(m);
    speakerButtons[kind] = m;
    return m;
  };
  mkBtn('previous', -0.46); mkBtn('playpause', 0); mkBtn('next', 0.46);
}
(function rightWall() {
  const z = -5.8;
  // Reduced brightness: toneMapped true, soft ambient glow, intensity 1.8 (was 7.0)
  const np = plane(3.3, 0.83, basic({ map: neonTex, transparent: true, depthWrite: false, toneMapped: true }), 5.75, 2.85, z + 0.06); np.castShadow = false; neon.plane = np;
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex, color: 0xfff0db, transparent: true, opacity: 0.035, blending: THREE.AdditiveBlending, depthWrite: false })); glow.position.set(5.75, 2.8, z + 0.1); glow.scale.set(3.2, 1.5, 1); scene.add(glow);
  const nl = new THREE.PointLight(0xfff3e2, neonSwitch.targetIntensity, 7.5, 2); nl.position.set(5.7, 2.8, z + 0.8); scene.add(nl);
  neon.light = nl; neon.glow = glow;

  // Vintage industrial pull-switch box mounted right under the '.' in 'vihaan.'
  box(0.065, 0.055, 0.045, matBrass, 6.55, 2.45, z + 0.08);
  cyl(0.012, 0.012, 0.02, matBrass, 6.55, 2.42, z + 0.08);

  // Beaded pull chain and brass acorn handle
  neonSwitch.group = new THREE.Group(); scene.add(neonSwitch.group);
  const chainLineGeo = new THREE.BufferGeometry();
  const chainPositions = new Float32Array(11 * 3);
  chainLineGeo.setAttribute('position', new THREE.BufferAttribute(chainPositions, 3));
  const chainLine = new THREE.Line(chainLineGeo, new THREE.LineBasicMaterial({ color: 0xc89e3a, linewidth: 2 }));
  neonSwitch.group.add(chainLine);
  neonSwitch.line = chainLine;

  neonSwitch.beads = [];
  for (let i = 0; i < 10; i++) {
    const b = sphere(0.0075, matBrass, 0, 0, 0, neonSwitch.group, 8, 6);
    b.castShadow = false;
    neonSwitch.beads.push(b);
  }

  // Brass acorn pull handle (fob) at the bottom
  const fobGroup = new THREE.Group();
  cyl(0.016, 0.010, 0.05, matBrass, 0, -0.025, 0, fobGroup, 12);
  sphere(0.010, matBrass, 0, 0, 0, fobGroup, 10, 8);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.0026, 8, 16), matBrass);
  ring.position.set(0, -0.05, 0); ring.rotation.y = Math.PI / 2;
  fobGroup.add(ring);
  neonSwitch.group.add(fobGroup);
  neonSwitch.fob = fobGroup;

  // Hit proxy for raycasting
  const hitMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.72, 8), new THREE.MeshBasicMaterial({ visible: false }));
  hitMesh.position.set(6.55, 2.05, z + 0.12);
  scene.add(hitMesh);
  neonSwitch.hitMesh = hitMesh;
  neonStringHit.push(hitMesh);
  updateNeonStringVisuals();
  buildAquariumAndSpeaker();
  const tl = new THREE.PointLight(0xdfe8ff, 3, 6, 2); tl.position.set(5.62, 2.3, -2.95); scene.add(tl);
  const pts = [[5.0, 4.6, -2.4], [5.5, 5.3, -2.5], [6.2, 4.8, -2.4], [6.0, 5.7, -2.6], [6.8, 5.2, -2.5], [7.3, 6.0, -2.6], [7.1, 4.9, -2.4]].map(p => V3(...p));
  const curve = new THREE.CatmullRomCurve3(pts);
  const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 96, 0.035, 10, false), matWhite); scene.add(tube);
  const sg = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex, color: 0xffffff, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false })); sg.position.set(6.2, 5.3, -2.5); sg.scale.set(3.4, 2.4, 1); scene.add(sg);
  const sl = new THREE.PointLight(0xffffff, 3, 6, 2); sl.position.set(6.2, 5.2, -2.0); scene.add(sl);
})();

/* ---------- basketball ---------- */
const ball = { mesh: null, homeSpot: V3(HOOP.x,0.12,0.55), v: new THREE.Vector3(), held: true, live: false, scored: false, timer: 0, prevY: 0, score: 0, shots: 0 };
let shootFollowThrough=0;
ball.mesh = sphere(0.12, std({ map: ballTex, roughness: 0.75 }), 0, -5, 0, undefined, 36, 28);
ball.mesh.position.copy(ball.homeSpot);ball.mesh.visible = true;

/* ---------- lights ---------- */
/* Daylight: a low sun raking in from the courtyard side, a bright sky dome and a
   warm bounce off all that timber. The old rig was three warm lamps in the dark.
   Brightened again Dec 29, 2026 — Nishant: the room still felt dark and lit by
   artificial lights. Stronger sky dome + sun, exposure up to 1.28: sunny morning. */
scene.add(new THREE.AmbientLight(0xeaf2fb, 1.05));
scene.add(new THREE.HemisphereLight(0xd9ecff, 0x9a7c56, 1.55));
const sun = new THREE.DirectionalLight(0xfff1d6, 3.6);
sun.position.set(7.5, 9.5, 6.0); sun.target.position.set(-1.0, 0.6, -2.4); scene.add(sun, sun.target);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -14; sun.shadow.camera.right = 14;
sun.shadow.camera.top = 12; sun.shadow.camera.bottom = -6;
sun.shadow.camera.near = 1; sun.shadow.camera.far = 34;
sun.shadow.bias = -0.0016; sun.shadow.normalBias = 0.075; sun.shadow.radius = 3;
const warm1 = new THREE.PointLight(0xffd7a8, 7, 16, 2); warm1.position.set(-5.0, 4.5, -1.6); scene.add(warm1);
const warm2 = new THREE.PointLight(0xffe0bc, 4, 12, 2); warm2.position.set(-2.2, 2.4, -1.9); scene.add(warm2);
const warm3 = new THREE.PointLight(0xffe6c8, 5, 12, 2); warm3.position.set(-8.5, 6.2, -1.9); scene.add(warm3);
const arcadeLight = new THREE.PointLight(0xff4d00, 7, 6, 2); arcadeLight.position.set(-0.1, 1.35, -2.2); scene.add(arcadeLight);
function spot(color, intensity, pos, target, angle, dist, shadow) {
  const s = new THREE.SpotLight(color, intensity, dist, angle, 0.6, 1.4); s.position.set(...pos); s.target.position.set(...target); scene.add(s, s.target);
  if (shadow) { s.castShadow = true; s.shadow.mapSize.set(shadow, shadow); s.shadow.bias = -0.0006; s.shadow.normalBias = 0.02; s.shadow.camera.near = 0.5; s.shadow.camera.far = dist; s.shadow.radius = 4; }
  return s;
}
const key = spot(0xf3ecdc, 9, [2.6, 3.35, 0.9], [2.0, 0, -2.2], 0.95, 14, 2048);         // floor / dog / patches
const stairSpot = spot(0xffe8cc, 13, [1.4, 5.8, 1.6], [-2.4, 0.9, -1.6], 0.8, 18, 2048);   // person + stairs
const hoopSpot = spot(0xfff6ec, 7, [2.4, 6.9, 1.2], [1.7, 1.6, -2.6], 0.62, 14, 1024);    // hoop, arcade, door
const tvSpot = spot(0xeef2ff, 6, [6.5, 5.5, 0.5], [5.0, 0.6, -2.7], 0.6, 14, 1024);       // TV pile
const railSpot = spot(0xdfe6f0, 4, [8, 7.2, 1.5], [3.5, 4.5, -1.5], 0.7, 16, 0);           // mezzanine railing
const fill = new THREE.PointLight(0xcfd8e6, 3.5, 16, 2); fill.position.set(4, 3.0, 3.5); scene.add(fill);
const stairLight = new THREE.PointLight(0xffe2c0, 2.4, 8, 2); stairLight.position.set(-1.0, 2.3, 0.9); scene.add(stairLight);
const doorLight = new THREE.PointLight(0xffffff, 2.2, 5, 2); doorLight.position.set(1.35, 1.7, -2.3); scene.add(doorLight);

/* ================= 5-in-1 arcade game engine (runs on the 3D cabinet screen) ================= */
const game = {
  activeGame: 'defender',
  on: false, running: false, over: false,
  px: 256, bullets: [], enemies: [], parts: [],
  score: 0, best: 0, bestByGame: { defender: 0, pacman: 0, dino: 0, breakout: 0, snake: 0 },
  lives: 3, spawnT: 0, fireT: 0, time: 0, keys: {},
  pac: null, dino: null, brk: null, snk: null, menuOpen: true, selectedIndex: 0
};
const G = arcadeTex.userData.ctx, GW = 512, GH = 384;

function initPacman() {
  const dots = [];
  for (let gx = 40; gx <= GW - 40; gx += 36) {
    for (let gy = 56; gy <= GH - 44; gy += 34) {
      if (Math.abs(gx - 256) < 28 && Math.abs(gy - 196) < 24) continue;
      dots.push({ x: gx, y: gy, big: (gx === 40 || gx === 472) && (gy === 56 || gy === 328), eaten: false });
    }
  }
  game.pac = {
    x: 256, y: 264, vx: 150, vy: 0, mouth: 0, powerT: 0,
    dots,
    ghosts: [
      { x: 140, y: 90, vx: 115, vy: 0, col: '#ff3860' },
      { x: 372, y: 90, vx: -115, vy: 0, col: '#38b6ff' },
      { x: 140, y: 158, vx: 0, vy: 110, col: '#ff8fd8' },
      { x: 372, y: 158, vx: 0, vy: -110, col: '#ffb340' }
    ]
  };
}

function initDino() {
  game.dino = { y: 0, vy: 0, speed: 250, spawnT: 0.7, obs: [], clouds: [{ x: 120, y: 80 }, { x: 340, y: 60 }, { x: 460, y: 105 }] };
}

function initBreakout() {
  const bricks = [];
  const cols = ['#e3000b', '#ff6a00', '#ffd500', '#3ad17a', '#38b6ff'];
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 9; c++) {
      bricks.push({ x: 32 + c * 50, y: 54 + r * 22, w: 44, h: 16, col: cols[r], alive: true });
    }
  }
  game.brk = { px: 256, bx: 256, by: GH - 64, vx: 190 * (Math.random() > 0.5 ? 1 : -1), vy: -230, bricks };
}

function initSnake() {
  game.snk = {
    dir: { x: 1, y: 0 }, nextDir: { x: 1, y: 0 }, stepT: 0,
    body: [{ x: 12, y: 10 }, { x: 11, y: 10 }, { x: 10, y: 10 }, { x: 9, y: 10 }],
    food: { x: 19, y: 10 }, gold: false
  };
}

function gameStart() {
  if(game.activeGame==='all'){document.getElementById('arcade-full-games-link')?.click();return;}
  game.menuOpen = false;
  Object.assign(game, { running: true, over: false, px: 256, bullets: [], enemies: [], parts: [], score: 0, lives: 3, spawnT: 0, fireT: 0, time: 0 });
  if (game.activeGame === 'pacman') initPacman();
  else if (game.activeGame === 'dino') initDino();
  else if (game.activeGame === 'breakout') initBreakout();
  else if (game.activeGame === 'snake') initSnake();
}

function endGame() {
  game.running = false;
  game.over = true;
  game.bestByGame[game.activeGame] = Math.max(game.bestByGame[game.activeGame] || 0, game.score);
  game.best = game.bestByGame[game.activeGame];
}

function selectArcadeGame(id) {
  if (!['defender', 'pacman', 'dino', 'breakout', 'snake', 'all'].includes(id)) return;
  game.selectedIndex = ['defender','pacman','dino','breakout','snake','all'].indexOf(id);
  game.menuOpen = true;
  game.running = false;
  game.over = false;
  game.activeGame = id;
  game.best = game.bestByGame[id] || 0;
  document.querySelectorAll('#arcade-game-dock .agd-btn[data-arcade-game]').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.arcadeGame === id);
  });
  if(document.getElementById('arcade-full-games-link'))document.getElementById('arcade-full-games-link').hidden=id!=='all';
}

function gameStep(dt) {
  if (!game.running) return;
  game.time += dt;
  const mode = game.activeGame;

  if (mode === 'defender') {
    const sp = 300;
    if (game.keys.left) game.px -= sp * dt;
    if (game.keys.right) game.px += sp * dt;
    game.px = Math.max(24, Math.min(GW - 24, game.px));
    game.fireT -= dt;
    if ((game.keys.fire || game.keys.up) && game.fireT <= 0) { game.bullets.push({ x: game.px, y: GH - 58 }); game.fireT = 0.20; }
    for (const b of game.bullets) b.y -= 480 * dt;
    game.bullets = game.bullets.filter(b => b.y > -10);
    game.spawnT -= dt;
    if (game.spawnT <= 0) {
      game.enemies.push({ x: 30 + Math.random() * (GW - 60), y: -20, s: 24 + Math.random() * 12, v: 55 + Math.random() * 50 + game.score * 0.4, w: (Math.random() - 0.5) * 60 });
      game.spawnT = Math.max(0.35, 1.0 - game.score * 0.004);
    }
    for (const e of game.enemies) { e.y += e.v * dt; e.x += Math.sin(game.time * 2 + e.s) * e.w * dt; }
    for (const e of game.enemies) for (const b of game.bullets) {
      if (!e.dead && !b.dead && Math.abs(e.x - b.x) < e.s / 2 + 4 && Math.abs(e.y - b.y) < e.s / 2 + 6) {
        e.dead = b.dead = true; game.score += 10;
        for (let k = 0; k < 10; k++) game.parts.push({ x: e.x, y: e.y, vx: (Math.random() - 0.5) * 260, vy: (Math.random() - 0.5) * 260, l: 0.5 });
      }
    }
    for (const e of game.enemies) if (!e.dead && e.y > GH - 40) { e.dead = true; game.lives--; if (game.lives <= 0) endGame(); }
    game.enemies = game.enemies.filter(e => !e.dead); game.bullets = game.bullets.filter(b => !b.dead);
    for (const p of game.parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.l -= dt; }
    game.parts = game.parts.filter(p => p.l > 0);
  } else if (mode === 'pacman') {
    if (!game.pac) initPacman();
    const P = game.pac;
    const sp = 165;
    if (game.keys.left) { P.vx = -sp; P.vy = 0; }
    else if (game.keys.right) { P.vx = sp; P.vy = 0; }
    else if (game.keys.up) { P.vx = 0; P.vy = -sp; }
    else if (game.keys.down) { P.vx = 0; P.vy = sp; }
    P.x += P.vx * dt; P.y += P.vy * dt;
    if (P.x < 24) P.x = GW - 24; if (P.x > GW - 24) P.x = 24;
    P.y = Math.max(46, Math.min(GH - 34, P.y));
    P.mouth += dt * 12;
    if (P.powerT > 0) P.powerT = Math.max(0, P.powerT - dt);
    let leftCount = 0;
    for (const d of P.dots) {
      if (!d.eaten) {
        if (Math.hypot(P.x - d.x, P.y - d.y) < 15) {
          d.eaten = true;
          game.score += d.big ? 50 : 10;
          if (d.big) P.powerT = 6.0;
        } else leftCount++;
      }
    }
    if (leftCount === 0) { for (const d of P.dots) d.eaten = false; game.score += 200; }
    for (const gh of P.ghosts) {
      gh.x += gh.vx * dt; gh.y += gh.vy * dt;
      if (gh.x < 34 || gh.x > GW - 34) gh.vx *= -1;
      if (gh.y < 52 || gh.y > GH - 40) gh.vy *= -1;
      if (Math.random() < dt * 1.6) {
        const dirs = [[120, 0], [-120, 0], [0, 120], [0, -120]];
        const pickD = dirs[Math.floor(Math.random() * dirs.length)];
        gh.vx = pickD[0]; gh.vy = pickD[1];
      }
      if (Math.hypot(P.x - gh.x, P.y - gh.y) < 20) {
        if (P.powerT > 0) {
          game.score += 100; gh.x = 256; gh.y = 92;
        } else {
          game.lives--;
          P.x = 256; P.y = 264;
          if (game.lives <= 0) endGame();
        }
      }
    }
  } else if (mode === 'dino') {
    if (!game.dino) initDino();
    const D = game.dino;
    D.speed = Math.min(460, 250 + game.time * 12);
    game.score = Math.floor(game.time * 18);
    if ((game.keys.fire || game.keys.up) && D.y <= 0.5) D.vy = 520;
    D.y += D.vy * dt;
    D.vy -= (game.keys.down ? 2400 : 1350) * dt;
    if (D.y < 0) { D.y = 0; D.vy = 0; }
    D.spawnT -= dt;
    if (D.spawnT <= 0) {
      const bird = Math.random() < 0.28 && game.score > 80;
      D.obs.push({ x: GW + 30, w: bird ? 30 : 22 + Math.random() * 16, h: bird ? 20 : 34 + Math.random() * 18, yOff: bird ? 38 : 0, bird });
      D.spawnT = 0.75 + Math.random() * 0.75;
    }
    for (const c of D.clouds) { c.x -= D.speed * 0.25 * dt; if (c.x < -40) c.x = GW + 40; }
    for (const o of D.obs) {
      o.x -= D.speed * dt;
      const dx = Math.abs((90) - o.x);
      const dinoBottom = D.y, dinoTop = D.y + (game.keys.down && D.y === 0 ? 24 : 42);
      const obsBottom = o.yOff, obsTop = o.yOff + o.h;
      if (dx < (16 + o.w / 2) && dinoTop > obsBottom + 4 && dinoBottom < obsTop - 4) {
        endGame();
      }
    }
    D.obs = D.obs.filter(o => o.x > -50);
  } else if (mode === 'breakout') {
    if (!game.brk) initBreakout();
    const B = game.brk;
    const sp = 340;
    if (game.keys.left) B.px -= sp * dt;
    if (game.keys.right) B.px += sp * dt;
    B.px = Math.max(48, Math.min(GW - 48, B.px));
    B.bx += B.vx * dt; B.by += B.vy * dt;
    if (B.bx < 12) { B.bx = 12; B.vx = Math.abs(B.vx); }
    if (B.bx > GW - 12) { B.bx = GW - 12; B.vx = -Math.abs(B.vx); }
    if (B.by < 42) { B.by = 42; B.vy = Math.abs(B.vy); }
    if (B.vy > 0 && B.by >= GH - 48 && B.by <= GH - 32 && Math.abs(B.bx - B.px) < 48) {
      const hitOffset = (B.bx - B.px) / 44;
      B.vy = -Math.abs(B.vy) * 1.02;
      B.vx = hitOffset * 260;
    }
    let aliveCount = 0;
    for (const br of B.bricks) {
      if (!br.alive) continue;
      aliveCount++;
      if (B.bx > br.x - 6 && B.bx < br.x + br.w + 6 && B.by > br.y - 6 && B.by < br.y + br.h + 6) {
        br.alive = false; B.vy *= -1; game.score += 25; break;
      }
    }
    if (aliveCount === 0) { for (const br of B.bricks) br.alive = true; B.vy = -Math.abs(B.vy); game.score += 200; }
    if (B.by > GH) {
      game.lives--;
      if (game.lives <= 0) endGame();
      else { B.bx = B.px; B.by = GH - 64; B.vy = -230; B.vx = 180 * (Math.random() > 0.5 ? 1 : -1); }
    }
  } else if (mode === 'snake') {
    if (!game.snk) initSnake();
    const S = game.snk;
    if (game.keys.left && S.dir.x === 0) S.nextDir = { x: -1, y: 0 };
    else if (game.keys.right && S.dir.x === 0) S.nextDir = { x: 1, y: 0 };
    else if (game.keys.up && S.dir.y === 0) S.nextDir = { x: 0, y: -1 };
    else if (game.keys.down && S.dir.y === 0) S.nextDir = { x: 0, y: 1 };
    S.stepT += dt;
    const interval = Math.max(0.065, 0.125 - Math.min(0.05, game.score * 0.00015));
    if (S.stepT >= interval) {
      S.stepT = 0;
      S.dir = S.nextDir;
      const COLS = 28, ROWS = 18;
      const head = { x: (S.body[0].x + S.dir.x + COLS) % COLS, y: (S.body[0].y + S.dir.y + ROWS) % ROWS };
      if (S.body.some(seg => seg.x === head.x && seg.y === head.y)) { endGame(); return; }
      S.body.unshift(head);
      if (head.x === S.food.x && head.y === S.food.y) {
        game.score += S.gold ? 50 : 15;
        S.food = { x: Math.floor(Math.random() * COLS), y: Math.floor(Math.random() * ROWS) };
        S.gold = Math.random() < 0.25;
      } else {
        S.body.pop();
      }
    }
  }
}

function gameDraw(t) {
  const g = G;
  const mode = game.activeGame;
  g.fillStyle = mode === 'pacman' ? '#050816' : mode === 'dino' ? '#0d1522' : mode === 'breakout' ? '#090b18' : mode === 'snake' ? '#05140d' : '#1a0805';
  g.fillRect(0, 0, GW, GH);
  g.strokeStyle = mode === 'snake' ? 'rgba(58,209,122,0.12)' : mode === 'pacman' ? 'rgba(56,182,255,0.13)' : 'rgba(255,77,0,0.16)';
  g.lineWidth = 1;
  for (let x = 0; x <= GW; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, GH); g.stroke(); }
  for (let y = (t * 40) % 32; y <= GH; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(GW, y); g.stroke(); }
  g.font = '700 15px "Geist Mono", monospace'; g.textBaseline = 'top'; g.textAlign = 'left';

  const TITLES = { defender: 'VIHAAN DEFENDER', pacman: 'PAC-VIHAAN 3D', dino: 'DINO TURBO RUN', breakout: 'BRICK BREAKER', snake: 'CYBER SNAKE' };
  const SUBS = { defender: '← → MOVE · SPACE FIRE', pacman: 'ARROWS / WASD STEER', dino: 'SPACE / ↑ JUMP · ↓ DUCK', breakout: '← → MOVE PADDLE', snake: 'ARROWS / WASD TURN' };

  if (game.on && game.menuOpen) {
    const names = ['DEFENDER','PAC-VIHAAN','DINO JUMP','BRICK BREAKER','CYBER SNAKE','ALL FULL GAMES'];
    g.fillStyle = '#091322'; g.fillRect(0,0,GW,GH);
    g.textAlign = 'center'; g.fillStyle = '#ffd500'; g.font = '700 24px "Geist Mono", monospace'; g.fillText('CHOOSE A GAME',256,54);
    names.forEach((name,i)=>{const x=256+(i%2?112:-112),y=120+Math.floor(i/2)*72,selected=i===game.selectedIndex;g.fillStyle=selected?'#ff5a12':'#1d2b3b';g.fillRect(x-96,y-22,192,46);g.strokeStyle=selected?'#ffd500':'#678';g.strokeRect(x-96,y-22,192,46);g.fillStyle='#fff';g.font='700 13px "Geist Mono", monospace';g.fillText(name,x,y+5);});
    g.fillStyle='#ffcf78';g.font='700 14px "Geist Mono", monospace';g.fillText('USE JOYSTICK OR ARROWS · BUTTON TO SELECT',256,354);
  } else if (!game.on) {
    // Attract mode on the 3D cabinet in lobby
    const cx = 256, cy = 175;
    g.strokeStyle = '#ff4a10'; g.lineWidth = 3;
    for (let i = 0; i < 7; i++) { const k = ((t * 0.5 + i / 7) % 1); const s = Math.pow(k, 2.2); const rw = 20 + s * 520, rh = 14 + s * 380; g.globalAlpha = 0.2 + s * 0.8; g.strokeRect(cx - rw / 2, cy - rh / 2, rw, rh); }
    g.globalAlpha = 1;
    g.fillStyle = '#ffd500'; g.font = '700 15px "Geist Mono", monospace'; g.textAlign = 'center';
    g.fillText('5-IN-1 ARCADE CABINET', cx, 66);
    g.fillStyle = '#ff4d00'; g.font = '700 44px "Geist", Arial, sans-serif';
    g.fillText('VIHAAN', cx, 104); g.fillText('ARCADE', cx, 150);
    g.fillStyle = '#ffffff'; g.font = '700 14px "Geist Mono", monospace';
    g.fillText('DEFENDER · PAC-MAN · DINO · BREAKOUT · SNAKE', cx, 218);
    if (Math.floor(t * 2) % 2 === 0) { g.font = '700 20px "Geist Mono", monospace'; g.fillStyle = '#ffd500'; g.fillText('CLICK CABINET TO PLAY ALL 5 GAMES', cx, 286); }
    g.font = '700 14px "Geist Mono", monospace'; g.fillStyle = '#ff6a2a'; g.fillText('HI-SCORE ' + String(game.best).padStart(5, '0'), cx, 338);
  } else {
    // Top HUD bar
    g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(0, 0, GW, 34);
    g.fillStyle = '#ffd500'; g.fillText(TITLES[mode] + '   SCORE ' + String(game.score).padStart(5, '0'), 14, 9);
    g.textAlign = 'right'; g.fillStyle = '#ff6a2a';
    g.fillText((mode === 'dino' || mode === 'snake') ? ('BEST ' + String(game.bestByGame[mode] || 0).padStart(5, '0')) : ('LIVES ' + '♥'.repeat(Math.max(0, game.lives))), GW - 14, 9);
    g.textAlign = 'left';

    if (mode === 'defender') {
      const px = game.px, py = GH - 44;
      g.fillStyle = '#ff4d00'; g.beginPath(); g.moveTo(px, py - 18); g.lineTo(px + 18, py + 12); g.lineTo(px, py + 4); g.lineTo(px - 18, py + 12); g.closePath(); g.fill();
      g.fillStyle = '#ffd0b0'; g.fillRect(px - 3, py - 6, 6, 10);
      g.fillStyle = '#ffd500'; for (const b of game.bullets) g.fillRect(b.x - 2, b.y - 8, 4, 12);
      for (const e of game.enemies) { g.fillStyle = '#ff4d00'; g.fillRect(e.x - e.s / 2, e.y - e.s / 2, e.s, e.s); g.fillStyle = '#0c0302'; g.fillRect(e.x - e.s / 4, e.y - e.s / 6, e.s / 8, e.s / 5); g.fillRect(e.x + e.s / 8, e.y - e.s / 6, e.s / 8, e.s / 5); }
      for (const p of game.parts) { g.fillStyle = `rgba(255,160,60,${p.l * 2})`; g.fillRect(p.x, p.y, 4, 4); }
    } else if (mode === 'pacman' && game.pac) {
      const P = game.pac;
      g.strokeStyle = '#1e50c8'; g.lineWidth = 3;
      g.strokeRect(20, 40, GW - 40, GH - 64);
      g.strokeRect(190, 155, 132, 74);
      for (const d of P.dots) {
        if (d.eaten) continue;
        g.fillStyle = d.big ? '#ffd500' : '#ffb899';
        g.beginPath(); g.arc(d.x, d.y, d.big ? 6 : 3, 0, Math.PI * 2); g.fill();
      }
      const ang = Math.atan2(P.vy, P.vx) || 0;
      const mOpen = 0.15 + Math.abs(Math.sin(P.mouth)) * 0.45;
      g.fillStyle = '#ffd500'; g.beginPath();
      g.moveTo(P.x, P.y); g.arc(P.x, P.y, 13, ang + mOpen, ang + Math.PI * 2 - mOpen); g.closePath(); g.fill();
      for (const gh of P.ghosts) {
        g.fillStyle = P.powerT > 0 ? '#2b6cff' : gh.col;
        g.beginPath(); g.arc(gh.x, gh.y - 2, 12, Math.PI, 0); g.lineTo(gh.x + 12, gh.y + 11); g.lineTo(gh.x - 12, gh.y + 11); g.closePath(); g.fill();
        g.fillStyle = '#fff'; g.fillRect(gh.x - 6, gh.y - 5, 4, 5); g.fillRect(gh.x + 2, gh.y - 5, 4, 5);
      }
    } else if (mode === 'dino' && game.dino) {
      const D = game.dino, groundY = GH - 58;
      g.fillStyle = 'rgba(255,255,255,0.18)';
      for (const c of D.clouds) { g.beginPath(); g.arc(c.x, c.y, 16, 0, Math.PI * 2); g.arc(c.x + 14, c.y + 3, 12, 0, Math.PI * 2); g.fill(); }
      g.strokeStyle = '#ffd500'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, groundY); g.lineTo(GW, groundY); g.stroke();
      const duck = game.keys.down && D.y === 0;
      const dh = duck ? 24 : 42, dw = duck ? 38 : 28;
      const dy = groundY - D.y - dh;
      g.fillStyle = '#3ad17a'; g.fillRect(76, dy, dw, dh);
      g.fillStyle = '#fff'; g.fillRect(76 + dw - 8, dy + 6, 5, 5);
      for (const o of D.obs) {
        g.fillStyle = o.bird ? '#ff8a00' : '#ff3860';
        g.fillRect(o.x - o.w / 2, groundY - o.yOff - o.h, o.w, o.h);
      }
    } else if (mode === 'breakout' && game.brk) {
      const B = game.brk;
      for (const br of B.bricks) {
        if (!br.alive) continue;
        g.fillStyle = br.col; g.fillRect(br.x, br.y, br.w, br.h);
      }
      g.fillStyle = '#38b6ff'; g.fillRect(B.px - 44, GH - 42, 88, 12);
      g.fillStyle = '#ffffff'; g.beginPath(); g.arc(B.bx, B.by, 7, 0, Math.PI * 2); g.fill();
    } else if (mode === 'snake' && game.snk) {
      const S = game.snk, cw = 16, ch = 16, ox = 32, oy = 54;
      g.strokeStyle = 'rgba(58,209,122,0.4)'; g.strokeRect(ox - 2, oy - 2, 28 * cw + 4, 18 * ch + 4);
      g.fillStyle = S.gold ? '#ffd500' : '#ff3860';
      g.fillRect(ox + S.food.x * cw + 1, oy + S.food.y * ch + 1, cw - 2, ch - 2);
      S.body.forEach((seg, idx) => {
        g.fillStyle = idx === 0 ? '#ffd500' : '#3ad17a';
        g.fillRect(ox + seg.x * cw + 1, oy + seg.y * ch + 1, cw - 2, ch - 2);
      });
    }

    g.textAlign = 'center';
    if (!game.running && !game.over) {
      g.fillStyle = 'rgba(0,0,0,0.68)'; g.fillRect(46, 100, GW - 92, 180);
      g.font = '700 34px "Geist", Arial, sans-serif'; g.fillStyle = '#ffd500'; g.fillText(TITLES[mode], 256, 126);
      g.font = '700 18px "Geist Mono", monospace'; g.fillStyle = '#ffffff';
      if (Math.floor(t * 2) % 2 === 0) g.fillText('PRESS SPACE OR CLICK TO START', 256, 184);
      g.font = '700 13px "Geist Mono", monospace'; g.fillStyle = '#ffb090'; g.fillText(SUBS[mode] + ' · USE BAR BELOW TO SWITCH GAME', 256, 232);
    }
    if (game.over) {
      g.fillStyle = 'rgba(0,0,0,0.74)'; g.fillRect(56, 100, GW - 112, 180);
      g.font = '700 40px "Geist", Arial, sans-serif'; g.fillStyle = '#ff4d00'; g.fillText('GAME OVER', 256, 122);
      g.font = '700 18px "Geist Mono", monospace'; g.fillStyle = '#ffd500'; g.fillText('SCORE ' + game.score + '   BEST ' + (game.bestByGame[mode] || 0), 256, 182);
      g.fillStyle = '#ffffff'; if (Math.floor(t * 2) % 2 === 0) g.fillText('PRESS SPACE OR CLICK TO PLAY AGAIN', 256, 224);
    }
  }
  // CRT scanlines
  g.fillStyle = 'rgba(0,0,0,0.20)'; for (let y = 0; y < GH; y += 4) g.fillRect(0, y, GW, 2);
  arcadeTex.needsUpdate = true;
}

document.querySelectorAll('#arcade-game-dock .agd-btn[data-arcade-game]').forEach(btn => {
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    selectArcadeGame(btn.dataset.arcadeGame);
  });
});
const fullGamesLink=document.createElement('a');fullGamesLink.id='arcade-full-games-link';fullGamesLink.href='games.html';fullGamesLink.className='agd-btn agd-link';fullGamesLink.textContent='OPEN ALL FULL GAMES →';fullGamesLink.hidden=true;document.getElementById('arcade-game-dock')?.appendChild(fullGamesLink);

/* ================= modes / camera ================= */
const state = { mode: 'home', tvIndex: 0, transT: 1, camFrom: new THREE.Vector3(), lookFrom: new THREE.Vector3(), lookCur: new THREE.Vector3(0.25, 2.15, -4.5), hover: null, dragStart: null };
const camBase = new THREE.Vector3(2.4, 1.9, 4.8);
const camLook = new THREE.Vector3(0.25, 2.15, -4.5);
const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
const tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3();
function arcadeCam() { const look = arcadeGroup.localToWorld(ARC.screenPos.clone()); const pos = arcadeGroup.localToWorld(ARC.screenPos.clone().addScaledVector(ARC.screenNormal, 1.3).add(V3(0, 0.1, 0))); look.y += 0.12; return [pos, look]; }
function hoopCam() { return [V3(HOOP.x + 0.05, 1.65, 3.0), V3(HOOP.x, HOOP.rimY - 0.2, HOOP.rimZ)]; }
function tvCam() { const tv = TV[state.tvIndex]; const c = tv.group.localToWorld(tv.screenPos.clone()); const n = V3(Math.sin(tv.group.rotation.y), 0, Math.cos(tv.group.rotation.y)); return [c.clone().addScaledVector(n, 0.5 + tv.w * 0.5), c]; }
function chessCam() { return [V3(0.52, 1.15, -4.05), V3(1.40, 0.42, -5.0)]; }
function flightCameraLift(player){const altitude=player.flightAltitude||0;return player.flight?altitude:Math.min(altitude,altitude*altitude*altitude);}
function speakerCam() {
  // Close on the Marshall's face (Dec 29, 2026): the speaker sits a
  // little left of centre so the music browser sheet has the right side.
  return [V3(5.30, 2.06, -0.92), V3(5.62, 1.88, -3.68)];
}
function targets() {
  if (state.mode === 'speaker') return speakerCam();
  if (state.mode === 'arcade') return arcadeCam();
  if (state.mode === 'hoop') return hoopCam();
  if (state.mode === 'tv') return tvCam();
  if (state.mode === 'chess') return chessCam();
  if (state.mode === 'trophy') { const i=state.trophyIndex||0, x=-11.4+(10+i+0.5)*0.815, side=i===0?-0.8:0.8; return [V3(x+side,2.95,-1.65),V3(x+side,2.75,-3.38)]; }
  const flightLift=twoPlayerMode?(flightCameraLift(vihaanState)+flightCameraLift(ahaanState))*0.5:flightCameraLift(vihaanState);
  if(twoPlayerMode&&state.mode==='home'){
    const cx=(vihaanState.x+ahaanState.x)/2,cz=(vihaanState.z+ahaanState.z)/2,mobile=innerWidth<700;
    const aimX=cx;
    const mobileDistance=10.8+Math.max(0,Math.hypot(vihaanState.x-ahaanState.x,vihaanState.z-ahaanState.z)-1.45)*0.62;
    return [tmpA.set(aimX+(mobile ? 0.8 : 2.4),(mobile?3.25:2.3)+flightLift,cz+(mobile?mobileDistance:9.3)),tmpB.set(aimX,mobile?1.45:1.85,cz-(mobile?1.6:1.4)).add(V3(0,flightLift,0))];
  }
  if(innerWidth < 700) return [tmpA.set(-0.4,3.0+flightLift,9.2),tmpB.set(-0.75,0.85+flightLift,-3.4)];
  const upH = vihaanState.onUpper ? Math.max(0, upperHeight(vihaanState.x, vihaanState.z)) : 0;
  const upLift = upH > 1 ? upH * 0.80 : 0;
  const upPan = upH > 1 ? (vihaanState.x - camLook.x) * 0.30 : 0;
  return [tmpA.copy(camBase).add(V3(0, flightLift + upLift, upLift * 0.5)), tmpB.copy(camLook).add(V3(upPan, flightLift + upLift * 0.95, 0))];
}
const HINTS = {
  home: '♟️ Play Chess with Bot &nbsp;·&nbsp; WASD / Arrows to Walk &nbsp;·&nbsp; Enter near the quad, skateboard, dog, or trophy',
  arcade: 'Joystick / dock chooses a game &nbsp;·&nbsp; cabinet button or Enter starts it &nbsp;·&nbsp; All Full Games opens the game library &nbsp;·&nbsp; ESC leave',
  hoop: 'Hold Space or drag up on the ball to shoot &nbsp;·&nbsp; nice shots score points &nbsp;·&nbsp; ESC leave',
  trophy: 'VIHAAN’S TROPHY &nbsp;·&nbsp; ESC or close the card to return',
  tv: '← → browse Vihaan\'s builds &nbsp;·&nbsp; click another CRT &nbsp;·&nbsp; ESC leave',
  chess: 'Click a white piece to view moves &nbsp;·&nbsp; Play vs Robo-Pawn 🤖 &nbsp;·&nbsp; ESC or Stand Up to leave',
  speaker: '🎵 Tap a song to play it on the big speaker &nbsp;·&nbsp; ESC to go back'
};
hintEl.innerHTML = HINTS.home; hintEl.classList.add('show');
const tvcap = document.getElementById('tvcap');
document.getElementById('tvcap-close')?.addEventListener('click', () => setMode('home'));
const arcadeDock = document.getElementById('arcade-game-dock');
const TV_HREFS = ['lego.html', 'lego.html', 'lego.html', 'chess.html', 'games.html', 'lego.html', 'lego.html'];
function showTV(i) {
  state.tvIndex = (i + TV.length) % TV.length; const site = TV[state.tvIndex].site;
  tvcap.querySelector('.idx').textContent = String(state.tvIndex + 1).padStart(2, '0') + ' / ' + String(TV.length).padStart(2, '0') + ' · ' + site.kind;
  tvcap.querySelector('.ttl').textContent = site.title; tvcap.querySelector('.desc').textContent = site.desc;
  const openBtn = tvcap.querySelector('.tv-open');
  if (openBtn) { openBtn.href = TV_HREFS[state.tvIndex] || 'lego.html'; openBtn.textContent = 'OPEN ' + (TV_HREFS[state.tvIndex] || 'lego.html').replace('.html','').toUpperCase() + ' PAGE →'; }
  tvcap.hidden = false;
  state.camFrom.copy(camera.position); state.lookFrom.copy(state.lookCur); state.transT = 0;
}
function setMode(m, arg) {
  if (window.markShadows) window.markShadows();
  if (m === 'tv' && arg !== undefined && state.mode === 'tv') { showTV(arg); return; }
  resetMovement();
  if (m === state.mode) return;
  state.camFrom.copy(camera.position); state.lookFrom.copy(state.lookCur); state.transT = 0; state.mode = m;
  if (m === 'trophy') state.trophyIndex = Number(arg)||0;
  hintEl.innerHTML = m==='home'&&twoPlayerMode?'VIHAAN: Arrows + Enter &nbsp;·&nbsp; AHAAN: WASD + E':(HINTS[m] || ''); hintEl.classList.add('show');
  document.documentElement.style.overflow = m === 'home' ? '' : 'hidden';
  if (m !== 'home') window.scrollTo(0, 0);
  game.on = m === 'arcade';
  if (arcadeDock) { arcadeDock.hidden = m !== 'arcade'; arcadeDock.classList.toggle('show', m === 'arcade'); }
  const spbEl = document.getElementById('speaker-browser');
  if (spbEl) spbEl.hidden = m !== 'speaker';
  if (m === 'speaker') updateSpeakerBrowserNow();
  if (game.on) { game.menuOpen = true; game.running = false; }
  ball.mesh.visible = m === 'hoop'||m==='home'; ball.held = true; ball.live = false;
  if(m==='hoop')ball.mesh.position.copy(vihaanShotHand());
  hudEl.hidden = m !== 'hoop'; hudMsg.textContent = '';
  canvas.style.cursor = m === 'home' ? '' : (m === 'hoop' ? 'grab' : 'default');
  canvas.classList.toggle('mode', m !== 'home');
  if (m === 'tv') showTV(arg === undefined ? state.tvIndex : arg); else tvcap.hidden = true;

  const chessHud = document.getElementById('chess-hud-modal');
  document.getElementById('canvas-container')?.classList.toggle('chess-fullscreen',m==='chess');
  const actionBar = document.getElementById('avatar-action-bar');
  if (actionBar) {
    actionBar.hidden = (m !== 'home');
  }
  if (chessHud) {
    if (m === 'chess') {
      chessHud.hidden = false;
      chessHud.classList.add('show');
      if (typeof vihaanState !== 'undefined') {
        vihaanState.queue = [];
        vihaanState.x = 0.73;
        vihaanState.z = -4.85;
        vihaanState.yaw = 1.32;
        vihaanState.standY = null;
        vihaanState.nextFoot = 0;
        for (const foot of vihaanRig.feet) { foot.position = null; foot.swing = null; }
        vihaanState.isSitting = true;
        vihaanState.seat = 'table';
        if (typeof vihaanRig !== 'undefined') vihaanRig.sitProgress = 1.0;
      }
      if (typeof chessGame !== 'undefined') {
        chessGame.showColorChoice();
      }
    } else {
      chessHud.classList.remove('show');
      chessHud.hidden = true;
    }
  }
}


// picking
const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
function pick(e) {
  const r = canvas.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const awardHit = ray.intersectObjects(trophyHit, false);
  if (awardHit.length) { state.pickAward = awardHit[0].object.userData.award; return 'trophy'; }
  if (ray.intersectObjects(neonStringHit, false).length) return 'neonString';
  const controlHit=ray.intersectObjects(arcadeControls,false);if(controlHit.length){state.arcadeControl=controlHit[0].object.userData.arcadeAction;return 'arcadeControl';}
  const spkHit=ray.intersectObjects(speakerHit,false);if(spkHit.length){state.speakerAction=spkHit[0].object.userData.speakerAction;return 'speaker';}
  if (ray.intersectObjects(speakerZoomHit, false).length) return 'speakerZoom';
  if (ray.intersectObjects(arcadeHit, false).length) return 'arcade';
  if (ray.intersectObjects(hoopHit, false).length) return 'hoop';
  if (ray.intersectObjects(dogHit, true).length) return 'dog';
  if (typeof chessHit !== 'undefined' && ray.intersectObjects(chessHit, true).length) return 'chess';
  const tvI = ray.intersectObjects(tvHit, false); if (tvI.length) { state.pickTV = tvI[0].object.userData.tv; return 'tv'; }
  return null;
}
/* the pendants, neon string, and sliding door react to pointer movement */
let lastPtr = null;
function hoverProps(e) {
  const r = canvas.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  slider.want = ray.intersectObjects(doorHit, false).length ? 1 : 0;
  const strHit = ray.intersectObjects(neonStringHit, false);
  if (strHit.length && lastPtr && !neonSwitch.isDragging) {
    const dx = (e.clientX - lastPtr.x) / r.width;
    neonSwitch.omegaX += Math.max(-1.8, Math.min(1.8, dx * 16));
    neonSwitch.omegaZ += 0.45;
  }
  const hits = ray.intersectObjects(pendantHit, false);
  if (hits.length && lastPtr) {
    const dx = (e.clientX - lastPtr.x) / r.width, dy = (e.clientY - lastPtr.y) / r.height;
    const hit = hits[0].object;
    const p = pendants.find(q => q.pv === hit.parent);
    if (p) { p.vx += Math.max(-0.9, Math.min(0.9, dx * 9)); p.vz += Math.max(-0.9, Math.min(0.9, dy * 6)); }
  }
  lastPtr = { x: e.clientX, y: e.clientY };
}
window.addEventListener('pointermove', (e) => {
  mouse.tx = (e.clientX / innerWidth) * 2 - 1; mouse.ty = (e.clientY / innerHeight) * 2 - 1;
  if (neonSwitch.isDragging) {
    const dy = (e.clientY - neonSwitch.dragStartY);
    const stretch = Math.max(0, Math.min(0.24, neonSwitch.dragStartDist + dy * 0.0018));
    neonSwitch.pullDist = stretch;
    if (lastPtr) {
      const dx = (e.clientX - lastPtr.x) / innerWidth;
      neonSwitch.thetaX += dx * 2.5;
    }
    if (stretch >= 0.11 && !neonSwitch.hasToggledThisDrag) {
      neonSwitch.hasToggledThisDrag = true;
      toggleNeon();
    }
    canvas.style.cursor = 'grabbing';
    lastPtr = { x: e.clientX, y: e.clientY };
    return;
  }
  if ((state.mode === 'home' || state.mode === 'tv') && (window.scrollY || 0) < 40 && e.target === canvas) {
    state.hover = pick(e);
    canvas.style.cursor = state.hover === 'neonString' ? 'grab' : (state.hover ? 'pointer' : '');
    hoverProps(e);
  } else {
    slider.want = 0; lastPtr = null;
  }
}, { passive: true });
canvas.addEventListener('pointerdown', (e) => {
  if(trophyDialog.open)return;
  const h = pick(e);
  if(state.mode==='arcade'&&h==='arcadeControl'&&game.menuOpen){const ids=['defender','pacman','dino','breakout','snake','all'];if(state.arcadeControl==='joystick')selectArcadeGame(ids[(game.selectedIndex+1)%ids.length]);else gameStart();return;}
  if (h === 'neonString') {
    neonSwitch.isDragging = true;
    neonSwitch.dragStartY = e.clientY;
    neonSwitch.dragStartDist = neonSwitch.pullDist;
    neonSwitch.hasToggledThisDrag = false;
    playNeonSound('pull');
    canvas.style.cursor = 'grabbing';
    return;
  }
  if (state.mode === 'home') {
    if(h==='dog'){petDog();return;}
    if (h === 'trophy') { openTrophy(state.pickAward); return; }
    if (h === 'chess') {
      walkVihaanToChessTable();
      return;
    }
    if (h === 'speaker') { speakerControl(state.speakerAction); return; }
    if (h === 'speakerZoom') { setMode('speaker'); return; }
    if (h) {
      setMode(h, h === 'tv' ? state.pickTV : undefined);
      return;
    }
    // Ground click to walk Vihaan
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hits = ray.intersectObjects(walkableMeshes, false).filter(hit => {
      return hit.face && (hit.object === floor || hit.face.normal.y > 0.9) && hit.point.y >= -0.01 &&
        (hit.object !== floor || !onStairs(hit.point.x, hit.point.z));
    });
    if (hits.length) {
      const pt = hits[0].point;
      showGroundReticle(pt.x, pt.y, pt.z);
      if (hits[0].object === mezzSlabMesh || hits[0].object === galleryMesh) {
        if (vihaanState.onUpper) vihaanState.queue = [{ x: pt.x, z: pt.z }];
        else goLevel2(pt.x, pt.z);
        return;
      }
      walkVihaanTo(pt.x, pt.z);
    }
    return;
  }
  if (state.mode === 'tv') { if (h === 'tv') showTV(state.pickTV); return; }
  if (state.mode === 'hoop' && ball.held) { state.dragStart = { x: e.clientX, y: e.clientY, t: performance.now() }; canvas.style.cursor = 'grabbing'; }
  if (state.mode === 'arcade' && !game.running && !game.menuOpen) gameStart();
});
window.addEventListener('pointerup', (e) => {
  if (neonSwitch.isDragging) {
    neonSwitch.isDragging = false;
    canvas.style.cursor = state.hover === 'neonString' ? 'grab' : '';
    if (!neonSwitch.hasToggledThisDrag && Math.abs(e.clientY - neonSwitch.dragStartY) < 14) {
      neonSwitch.autoPullT = 0;
      neonSwitch.autoToggled = false;
      playNeonSound('pull');
    } else {
      neonSwitch.pullVel = -2.6;
      neonSwitch.omegaX += (Math.random() - 0.5) * 2.4;
      neonSwitch.omegaZ += 1.6 + Math.random() * 0.7;
    }
    return;
  }
  if (state.mode === 'hoop' && state.dragStart && ball.held) {
    const dx = e.clientX - state.dragStart.x, dy = e.clientY - state.dragStart.y;
    canvas.style.cursor = 'grab';
    if (-dy > 18) throwBall(dx, -dy, performance.now() - state.dragStart.t);
    state.dragStart = null;
  }
});
window.addEventListener('keydown', (e) => {
  if (trophyDialog.open || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
  const interactionPrompt=document.getElementById('world-interaction');
  if(e.target===interactionPrompt&&(e.key==='Enter'||e.key===' '))return;
  if (state.mode === 'home' && ['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','w','a','s','d','W','A','S','D'].includes(e.key)) e.preventDefault();
  if (state.mode === 'home' && e.key === 'Enter') {
    e.preventDefault();
    if(interactNearVihaan())return;
  }
  if(state.mode==='home'&&twoPlayerMode&&e.key.toLowerCase()==='e'){
    e.preventDefault();interactNearAhaan();return;
  }
  if(state.mode==='home'&&e.key==='Shift'&&!e.repeat){if(broom.on)setBroom(false);else{vihaanState.flight=!vihaanState.flight;if(!vihaanState.flight)vihaanState.flightRiseHeld=false;}}
  if(state.mode==='home'&&twoPlayerMode&&e.key.toLowerCase()==='q'&&!e.repeat){ahaanState.flight=!ahaanState.flight;if(!ahaanState.flight)ahaanState.flightRiseHeld=false;}
  if(state.mode==='home'&&e.code==='Space'&&vihaanState.flight){e.preventDefault();vihaanState.flightRiseHeld=true;}
  if(state.mode==='home'&&twoPlayerMode&&e.key.toLowerCase()==='r'&&ahaanState.flight){ahaanState.flightRiseHeld=true;}
  if (e.key === 'Escape' && state.mode !== 'home') { setMode('home'); return; }
  if (state.mode === 'home') {
    if(twoPlayerMode){
      if(e.key==='ArrowLeft')vihaanState.keys.left=true;
      if(e.key==='ArrowRight')vihaanState.keys.right=true;
      if(e.key==='ArrowUp')vihaanState.keys.up=true;
      if(e.key==='ArrowDown')vihaanState.keys.down=true;
      const key=e.key.toLowerCase();
      if(key==='a')ahaanState.keys.left=true;if(key==='d')ahaanState.keys.right=true;
      if(key==='w')ahaanState.keys.up=true;if(key==='s')ahaanState.keys.down=true;
      if(e.key.startsWith('Arrow'))vihaanState.navTarget=null;
    }else{
      if (['ArrowLeft', 'a', 'A'].includes(e.key)) { vihaanState.keys.left = true; vihaanState.navTarget = null; }
      if (['ArrowRight', 'd', 'D'].includes(e.key)) { vihaanState.keys.right = true; vihaanState.navTarget = null; }
      if (['ArrowUp', 'w', 'W'].includes(e.key)) { vihaanState.keys.up = true; vihaanState.navTarget = null; }
      if (['ArrowDown', 's', 'S'].includes(e.key)) { vihaanState.keys.down = true; vihaanState.navTarget = null; }
    }
  }
  if (state.mode === 'arcade') {
    if (game.menuOpen && ['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','a','A','d','D','w','W','s','S'].includes(e.key)) {
      e.preventDefault();
      const delta = ['ArrowRight','d','D','ArrowDown','s','S'].includes(e.key) ? 1 : -1;
      const ids = ['defender','pacman','dino','breakout','snake','all'];
      selectArcadeGame(ids[(game.selectedIndex + delta + ids.length) % ids.length]);
      return;
    }
    if (game.menuOpen && e.key === 'Enter') { gameStart(); return; }
    if (['ArrowLeft', 'a', 'A'].includes(e.key)) game.keys.left = true;
    if (['ArrowRight', 'd', 'D'].includes(e.key)) game.keys.right = true;
    if (['ArrowUp', 'w', 'W'].includes(e.key)) game.keys.up = true;
    if (['ArrowDown', 's', 'S'].includes(e.key)) game.keys.down = true;
    if (e.key === ' ' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') { game.keys.fire = true; if (!game.running) gameStart(); }
    if ([' ', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) e.preventDefault();
  }
  if (state.mode === 'hoop' && e.key === ' ') { e.preventDefault(); if (ball.held) throwBall(0, 150, 250); }
  if (state.mode === 'tv') { if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); showTV(state.tvIndex + 1); } if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); showTV(state.tvIndex - 1); } }
});
document.getElementById('world-interaction')?.addEventListener('click',e=>{const prompt=e.currentTarget;updateWorldInteraction();if(prompt.hidden)return;if(prompt.dataset.player==='ahaan')interactNearAhaan();else if(prompt.dataset.player==='vihaan')interactNearVihaan();});
document.getElementById('aab-two-player')?.addEventListener('click',()=>setTwoPlayerMode(!twoPlayerMode));
document.getElementById('btn-flight-vihaan')?.addEventListener('click',()=>{if(broom.on){setBroom(false);vihaanState.flight=true;}else{vihaanState.flight=!vihaanState.flight;if(!vihaanState.flight)vihaanState.flightRiseHeld=false;}});
document.getElementById('btn-broom')?.addEventListener('click',()=>{setBroom(!broom.on);});
document.getElementById('btn-flight-ahaan')?.addEventListener('click',()=>{if(twoPlayerMode){ahaanState.flight=!ahaanState.flight;if(!ahaanState.flight)ahaanState.flightRiseHeld=false;}});
function bindTouchRise(buttonId,player){
  const button=document.getElementById(buttonId);if(!button)return;
  const release=()=>{player.flightRiseHeld=false;};
  button.addEventListener('pointerdown',e=>{if(!player.flight)return;e.preventDefault();e.stopPropagation();player.flightRiseHeld=true;if(e.isTrusted)try{button.setPointerCapture?.(e.pointerId);}catch{}});
  button.addEventListener('pointerup',release);button.addEventListener('pointercancel',release);button.addEventListener('lostpointercapture',release);
}
bindTouchRise('btn-rise-vihaan',vihaanState);bindTouchRise('btn-rise-ahaan',ahaanState);
window.addEventListener('keyup', (e) => {
  if(e.code==='Space')vihaanState.flightRiseHeld=false;
  if(e.key.toLowerCase()==='r'&&typeof ahaanState!=='undefined')ahaanState.flightRiseHeld=false;
  if (state.mode === 'home') {
    if(twoPlayerMode){
      if(e.key==='ArrowLeft')vihaanState.keys.left=false;
      if(e.key==='ArrowRight')vihaanState.keys.right=false;
      if(e.key==='ArrowUp')vihaanState.keys.up=false;
      if(e.key==='ArrowDown')vihaanState.keys.down=false;
      const key=e.key.toLowerCase();
      if(key==='a')ahaanState.keys.left=false;if(key==='d')ahaanState.keys.right=false;
      if(key==='w')ahaanState.keys.up=false;if(key==='s')ahaanState.keys.down=false;
    }else{
      if (['ArrowLeft', 'a', 'A'].includes(e.key)) vihaanState.keys.left = false;
      if (['ArrowRight', 'd', 'D'].includes(e.key)) vihaanState.keys.right = false;
      if (['ArrowUp', 'w', 'W'].includes(e.key)) vihaanState.keys.up = false;
      if (['ArrowDown', 's', 'S'].includes(e.key)) vihaanState.keys.down = false;
    }
  }
  if (['ArrowLeft', 'a', 'A'].includes(e.key)) game.keys.left = false;
  if (['ArrowRight', 'd', 'D'].includes(e.key)) game.keys.right = false;
  if (['ArrowUp', 'w', 'W'].includes(e.key)) game.keys.up = false;
  if (['ArrowDown', 's', 'S'].includes(e.key)) game.keys.down = false;
  if (e.key === ' ' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') game.keys.fire = false;
});
window.addEventListener('blur', () => resetMovement(false));
document.addEventListener('visibilitychange', () => { if (document.hidden) resetMovement(false); });
window.addEventListener('scroll', () => { if (state.mode !== 'home' && (window.scrollY || 0) > 60) setMode('home'); }, { passive: true });

/* ---------- basketball physics ---------- */
const fwd = new THREE.Vector3(), right = new THREE.Vector3(), upv = new THREE.Vector3();
function vihaanShotHand(){personGroup.updateMatrixWorld(true);return personGroup.localToWorld(V3(.35,.35,-.31)).add(V3(.15,.04,.03));}
function heldPos(out) {
  if(state.mode==='hoop')return vihaanShotHand();
  camera.getWorldDirection(fwd); right.crossVectors(fwd, UP).normalize(); upv.crossVectors(right, fwd).normalize();
  return out.copy(camera.position).addScaledVector(fwd, 0.95).addScaledVector(upv, -0.32).addScaledVector(right, 0.06);
}
function updateHomeBallPresentation(){
  if(state.mode!=='home'||!ball.mesh)return;
  ball.mesh.visible=true;ball.held=true;ball.live=false;
  const nearHoop=Math.hypot(vihaanState.x-2.0,vihaanState.z-1.1)<1.5;
  const target=nearHoop?vihaanShotHand():ball.homeSpot;
  ball.mesh.position.lerp(target,nearHoop?.32:.12);
}
function throwBall(dx, dyUp, ms) {
  shootFollowThrough=1;
  ball.held = false; ball.live = true; ball.scored = false; ball.timer = 0; ball.shots++;
  const p = ball.mesh.position;
  const target = V3(HOOP.x, HOOP.rimY + 0.05, HOOP.rimZ);
  const horiz = V3(target.x - p.x, 0, target.z - p.z); const dist = horiz.length(); horiz.normalize();
  const T = 1.05; const power = Math.min(1.12, Math.max(0.8, 0.86 + 0.14 * (dyUp / 150)));
  const vh = dist / T * power, vy = ((target.y - p.y) + 0.5 * 9.8 * T * T) / T * (0.85 + 0.15 * power);
  ball.v.copy(horiz).multiplyScalar(vh).addScaledVector(right, dx * 0.0022); ball.v.y = vy;
  ball.prevY = p.y; hudMsg.textContent = ''; hudScore.textContent = 'SCORE ' + ball.score + '  ·  SHOTS ' + ball.shots;
}
function ballStep(dt) {
  const p = ball.mesh.position, v = ball.v, r = 0.12;
  if (ball.held) { if(state.mode==='hoop')p.copy(vihaanShotHand());else{heldPos(tmpA);p.lerp(tmpA,0.35);}ball.mesh.rotation.y += dt * 0.5; return; }
  ball.timer += dt;
  v.y -= 9.8 * dt; p.addScaledVector(v, dt);
  ball.mesh.rotation.x -= v.z * dt * 4; ball.mesh.rotation.z += v.x * dt * 4;
  // floor
  if (p.y < r) { p.y = r; if (Math.abs(v.y) > 0.4) v.y = -v.y * 0.58; else v.y = 0; v.x *= 0.88; v.z *= 0.88; }
  // backboard
  if (v.z < 0 && p.z - r < HOOP.boardZ + 0.02 && p.z > HOOP.boardZ - 0.3 && Math.abs(p.x - HOOP.x) < HOOP.boardHalfW + r && Math.abs(p.y - HOOP.boardY) < HOOP.boardHalfH + r) { p.z = HOOP.boardZ + 0.02 + r; v.z = -v.z * 0.62; v.x *= 0.85; }
  // back wall / column behind the hoop
  if (p.z < -3.3 + r) { p.z = -3.3 + r; v.z = -v.z * 0.5; }
  // rim: closest point on the ring
  const dx = p.x - HOOP.x, dz = p.z - HOOP.rimZ; const hd = Math.hypot(dx, dz) || 1e-6;
  const qx = HOOP.x + dx / hd * HOOP.R, qz = HOOP.rimZ + dz / hd * HOOP.R;
  const nx = p.x - qx, ny = p.y - HOOP.rimY, nz = p.z - qz; const nd = Math.hypot(nx, ny, nz);
  const minD = r + HOOP.tube;
  if (nd < minD && nd > 1e-6) { const k = (minD - nd); p.x += nx / nd * k; p.y += ny / nd * k; p.z += nz / nd * k; const vn = (v.x * nx + v.y * ny + v.z * nz) / nd; if (vn < 0) { v.x -= 1.5 * vn * nx / nd; v.y -= 1.5 * vn * ny / nd; v.z -= 1.5 * vn * nz / nd; v.multiplyScalar(0.92); } }
  // score
  if (!ball.scored && ball.prevY > HOOP.rimY && p.y <= HOOP.rimY && v.y < 0 && hd < HOOP.R - 0.03) { ball.scored = true; ball.score += 2; hudScore.textContent = 'SCORE ' + ball.score + '  ·  SHOTS ' + ball.shots; hudMsg.textContent = hd < 0.06 ? 'Nice swish!' : 'Nice shot!'; }
  ball.prevY = p.y;
  const slow = p.y <= r + 0.001 && v.length() < 0.35;
  if (slow || ball.timer > 6 || p.z > camera.position.z + 1 || p.y < -1) { ball.held = true; ball.live = false; if (!ball.scored) { hudScore.textContent = 'SCORE ' + ball.score + '  ·  SHOTS ' + ball.shots; } }
}

/* ================= sizing / loop ================= */
let lastW = 0, lastH = 0, lastDPR = 0;
function viewport() {
  let w = innerWidth || document.documentElement.clientWidth || 0, h = innerHeight || document.documentElement.clientHeight || 0;
  if (!w || !h) { w = Math.min(screen.width || 1440, 1600); h = Math.min(screen.height || 900, 900); }
  return [Math.max(1, w), Math.max(1, h)];
}
function resize() {
  const [w, h] = viewport(); if (w === lastW && h === lastH && DPR === lastDPR) return; lastW = w; lastH = h; lastDPR = DPR;
  renderer.setPixelRatio(DPR); renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  const rw = Math.max(2, Math.floor(w * DPR)), rh = Math.max(2, Math.floor(h * DPR));
  rt.setSize(rw, rh); postMat.uniforms.uRes.value.set(rw, rh);
}
new ResizeObserver(() => resize()).observe(document.documentElement);
window.addEventListener('resize', resize);

const t0 = performance.now();
let frame = 0, lastNow = t0, slowFrames = 0;
const ease = (x) => x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
function render(now) {
  resize();
  const t = (now - t0) / 1000; const dt = Math.min(0.05, Math.max(0, (now - lastNow) / 1000)); lastNow = now;
  mouse.x += (mouse.tx - mouse.x) * 0.06; mouse.y += (mouse.ty - mouse.y) * 0.06;
  const [cp, cl] = targets();
  if(twoPlayerMode&&state.mode==='home'){
    const follow=1-Math.exp(-3.2*dt);camera.position.lerp(cp,follow);state.lookCur.lerp(cl,follow);
  }else{
    state.transT = Math.min(1, state.transT + dt / 1.15); const e = ease(state.transT);
    camera.position.lerpVectors(state.camFrom, cp, e); state.lookCur.lerpVectors(state.lookFrom, cl, e);
  }
  camera.lookAt(state.lookCur);
  // damped pendulums: they keep swinging after the pointer has gone
  for (const p of pendants) {
    p.vx += (-2.6 * p.ax - 0.62 * p.vx) * dt;
    p.vz += (-2.6 * p.az - 0.62 * p.vz) * dt;
    p.ax += p.vx * dt; p.az += p.vz * dt;
    p.pv.rotation.z = -p.ax; p.pv.rotation.x = p.az;
  }
  if (slider.front) {
    const doorWant = (state.mode === 'home' ? (slider.want || (typeof vihaanState !== 'undefined' && vihaanState.z < -2.6 ? 1 : 0)) : (state.mode === 'chess' ? 1 : 0));
    slider.t += (doorWant - slider.t) * Math.min(1, dt * 5);
    slider.front.position.x = slider.shut + (slider.open - slider.shut) * slider.t;
  }
  if (typeof updateVihaanMovement === 'function') {
    updateVihaanMovement(dt, t);
  }
  gameStep(dt); gameDraw(game.on ? t : 0); // attract screen is a still poster until someone plays (Dec 29, 2026)
  refreshBoards();
  updateLyricDisplay();
  updateAquarium(t, dt);
  for (const bk in speakerButtons) { const bb = speakerButtons[bk]; bb.userData.pressT = Math.max(0, Math.min(1, (bb.userData.pressT || 0) - dt * 2.5)); const hov = state.hover === 'speaker' && state.speakerAction === bk ? 0.14 : 0; const bs = 1 + hov + 0.22 * bb.userData.pressT; bb.scale.set(bs, bs, 1); }
  if (playpauseTex && playGlyphShowsPause !== !!npState.isPlaying) { playGlyphShowsPause = !!npState.isPlaying; const pg = playpauseTex.userData.ctx; if (pg) { paintBtnGlyphRef(pg, 'playpause', playGlyphShowsPause); playpauseTex.needsUpdate = true; } }
  // Pull string physics & comfortable warm neon lighting (reduced brightness & interactive toggle)
  stepNeonSwitch(dt);
  if (neon.plane && neonSwitch.flickerT <= 0) {
    if (neonSwitch.on) {
      neon.plane.material.opacity = 0.95;
      neon.light.intensity = neonSwitch.targetIntensity;
      neon.glow.material.opacity = 0.035;
    } else {
      neon.plane.material.opacity = 0.35;
      neon.light.intensity = 0;
      neon.glow.material.opacity = 0;
    }
  }
  if (state.mode === 'hoop') ballStep(dt);
  // Crisp TV screens with zero static snow fuzz
  TV.forEach((tv, i) => {
    const focused = state.mode === 'tv' && state.tvIndex === i;
    if (focused || (frame + i) % 6 === 0) { tv.site.draw(tv.ctx, 640, 480, t); tv.tex.needsUpdate = true; }
    tv.snowLevel = 0; tv.snow.material.opacity = 0; tv.snow.visible = false; tv.light.intensity = 1.2;
  });
  arcadeLight.intensity = 6.5;
  postMat.uniforms.uFade.value = Math.min(1, Math.max(0, (t - 0.25) / 1.4));
  syncVHS(dt);
  renderer.setRenderTarget(rt); renderer.render(scene, camera);
  renderer.setRenderTarget(null); renderer.render(postScene, postCam);
  renderTrophyPreview();
  frame++;
}
renderer.shadowMap.autoUpdate = false;
renderer.shadowMap.needsUpdate = true;
let shadowDirty = 2;
window.markShadows = () => { shadowDirty = 2; };
function loop(now) {
  // the lobby is the backdrop for the machine screen now, so it keeps drawing there
  const visible = trophyDialog.open || (window.scrollY || 0) < lastH * 1.05 || document.body.classList.contains('machine');
  if (visible) {
    if (ball.live || shadowDirty > 0) { renderer.shadowMap.needsUpdate = true; if (!ball.live) shadowDirty--; }
    const a = performance.now(); render(now); const cost = performance.now() - a;
    if (cost > 22) { if (++slowFrames > 60 && DPR > 1) { DPR = Math.max(1, DPR - 0.5); slowFrames = 0; } } else slowFrames = Math.max(0, slowFrames - 1);
  }
  requestAnimationFrame(loop);
}
state.camFrom.copy(camBase); state.lookFrom.copy(camLook); camera.position.copy(camBase);
resize();
render(performance.now());
loaderEl.classList.add('done');
requestAnimationFrame(loop);

/* Avatar Action Bar buttons */
document.getElementById('btn-action-trophies').addEventListener('click',()=>openTrophy(0));
document.getElementById('btn-action-chess')?.addEventListener('click', (e) => {
  e.stopPropagation();
  setMode('chess');
});
document.getElementById('btn-action-stairs')?.addEventListener('click', (e) => {
  e.stopPropagation();
  walkVihaanToStairsTop();
});
document.getElementById('btn-action-level2')?.addEventListener('click', (e) => {
  e.stopPropagation();
  goLevel2();
});
document.getElementById('btn-action-ground')?.addEventListener('click', (e) => {
  e.stopPropagation();
  goGround();
});
document.getElementById('btn-action-board-run')?.addEventListener('click',e=>{e.stopPropagation();startBoardRun();});
document.getElementById('btn-action-sit')?.addEventListener('click', (e) => {
  e.stopPropagation();
  walkVihaanToStairsBottom();
});
document.getElementById('btn-action-hoop')?.addEventListener('click', (e) => {
  e.stopPropagation();
  walkVihaanTo(2.0,1.1,()=>setMode('hoop'));
});
document.getElementById('btn-action-arcade')?.addEventListener('click', (e) => {
  e.stopPropagation();
  setMode('arcade');
});

/* Chess HUD buttons */
document.getElementById('chm-close-btn')?.addEventListener('click', () => {
  setMode('home');
});
document.getElementById('chm-btn-stand')?.addEventListener('click', () => {
  setMode('home');
  walkVihaanTo(0.9, -2.5);
});
document.getElementById('chm-btn-new')?.addEventListener('click', () => {
  if (typeof chessGame !== 'undefined') chessGame.showColorChoice();
});
document.getElementById('chm-view-toggle')?.addEventListener('click', (event) => {
  const button=event.currentTarget,show3D=document.getElementById('chm-3d-wrap').hidden;
  document.getElementById('chm-3d-wrap').hidden=!show3D;
  document.getElementById('chm-board').hidden=show3D;
  button.textContent=show3D?'▦ Switch to 2D board':'🧊 Switch to 3D board';
  button.setAttribute('aria-pressed',String(show3D));
  if(show3D){resizeChess3D();renderChess3D(chessGame);}
});
document.getElementById('chm-battle-skip')?.addEventListener('click', finishChessBattle);
document.querySelectorAll('[data-move-nav]').forEach(button=>button.addEventListener('click',()=>chessGame.navigateMoves(button.dataset.moveNav)));
document.getElementById('chm-flip-board')?.addEventListener('click',()=>chessGame.flipBoard());
document.getElementById('chm-btn-resign')?.addEventListener('click',()=>{
  if(chessGame.gameOver)return;
  chessGame.gameOver=true;chessGame.status='You resigned. Robo-Pawn wins this round.';
  chessGame.updateSpeech('Good game, Vihaan! Want to try another match?');chessGame.render();
});
document.getElementById('chm-btn-draw')?.addEventListener('click',()=>{
  if(chessGame.gameOver)return;
  chessGame.gameOver=true;chessGame.status='Draw agreed — well played!';
  chessGame.updateSpeech('A draw it is! That was a thoughtful game.');chessGame.render();
});
document.querySelectorAll('[data-player-color]').forEach(btn => {
  btn.addEventListener('click', () => {
    let color = btn.dataset.playerColor;
    if (color === 'random') {
      const key = 'robotChessNextRandomColor';
      try {
        color = localStorage.getItem(key) || 'w';
        localStorage.setItem(key, color === 'w' ? 'b' : 'w');
      } catch (e) { color = 'w'; }
    }
    chessGame.init(color);
  });
});
document.getElementById('chm-btn-hint')?.addEventListener('click', () => {
  if (typeof chessGame !== 'undefined') chessGame.getTacticalHint();
});
document.querySelectorAll('.chm-lvl').forEach(btn => {
  btn.addEventListener('click', (e) => {
    document.querySelectorAll('.chm-lvl').forEach(b => b.classList.remove('active'));
    e.currentTarget.classList.add('active');
    if (typeof chessGame !== 'undefined') {
      chessGame.botLevel = parseInt(e.currentTarget.dataset.lvl || '750', 10);
      document.getElementById('chm-left-bot-rating').textContent=String(chessGame.botLevel);
      document.getElementById('chm-right-bot-rating').textContent=String(chessGame.botLevel);
      playChessSound('step');
    }
  });
});

window.__slider = slider; window.__pend = () => pendants.map(p => ({ x: +p.ax.toFixed(4), z: +p.az.toFixed(4) }));
window.__sblvl = {
  scene, camera, renderer, state, game, ball, TV, characters, quad, ahaanQuad, skateboard, roomPlants, largeRoomPlants, dogGroup, dogTail, ahaanGroup, ahaanState, ahaanRig, vihaanRightArm:vihaanRig.rightArm, vihaanJetpack, ahaanJetpack, arcadeControls, progressPlaque, startBoardRun, selectArcadeGame, chess3D,
  projectChess3DSquare(row,col,y=0){const point=new THREE.Vector3(col-3.5,y,row-3.5).project(chess3D.camera),rect=chess3D.renderer.domElement.getBoundingClientRect();return {x:rect.left+(point.x+1)*rect.width/2,y:rect.top+(1-point.y)*rect.height/2};},
  vihaanState, chessGame, walkVihaanTo, walkVihaanToStairsTop, walkVihaanToStairsBottom, walkVihaanToChessTable, setTwoPlayerMode,
  get twoPlayerMode(){return twoPlayerMode;},
  getWalkHeight, trophyAwards, openTrophy,
  movementStep(n=1,dt=1/60) { for(let i=0;i<n;i++)updateVihaanMovement(dt, i*dt); return this.movementSnapshot(); },
  placeVihaan(x,z) { vihaanState.x=x;vihaanState.z=z;vihaanState.isSitting=false;vihaanState.seat='none';vihaanState.standY=null;vihaanState.queue=[];for(const f of vihaanRig.feet){f.position=null;f.swing=null;}updateVihaanMovement(1/60,0);return this.movementSnapshot(); },
  enter() { window.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true})); },
  movementSnapshot() { return {x:vihaanState.x,y:vihaanState.y,z:vihaanState.z,yaw:vihaanState.yaw,walking:vihaanState.isWalking,queue:vihaanState.queue.length,feet:vihaanRig.feet.map(f=>({side:f.side,ankleReach:f.ankleReach,position:f.position?.toArray(),support:f.position?getWalkHeight(f.position.x,f.position.z):null,swing:!!f.swing,visible:f.walking.visible}))}; },
  bounds() { return characters.map(g => { const b = new THREE.Box3().setFromObject(g); return { min: b.min.toArray().map(v => +v.toFixed(3)), max: b.max.toArray().map(v => +v.toFixed(3)) }; }); },
  steps: Array.from({ length: STEPS }, (_, i) => ({ min: [X_BOTTOM - (i + 1) * RUN, 0, Z0], max: [X_BOTTOM - i * RUN, STEP_TOP(i), i < 3 ? Z1 + 0.55 - i * 0.12 : Z1] })),
  setMode, showTV, throwBall, vihaanShotHand, render: () => render(performance.now()),
  pickAt(e) { return pick(e); },
  setMouse(x, y) { mouse.x = mouse.tx = x; mouse.y = mouse.ty = y; },
  step(n) { for (let i = 0; i < n; i++) { gameStep(1 / 60); if (state.mode === 'hoop') ballStep(1 / 60); state.transT = Math.min(1, state.transT + 1 / 69); } },
  get dpr() { return DPR; }, set dpr(v) { DPR = v; }, rt
};

