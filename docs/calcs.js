// Pure calculation and unit functions. No DOM here, so tests/calcs.test.mjs can run them in Node.
// Every function takes and returns SI values (m, N, Pa, kg, s); the UI converts at the edges.

export const G0 = 9.80665; // standard gravity, m/s^2

// Factor to SI for each unit. si/us name the default unit for each unit system.
export const UNITS = {
  length:    { si: 'mm', us: 'in', u: { m: 1, cm: 1e-2, mm: 1e-3, in: 0.0254, ft: 0.3048 } },
  area:      { si: 'mm²', us: 'in²', u: { 'm²': 1, 'cm²': 1e-4, 'mm²': 1e-6, 'in²': 0.0254 ** 2, 'ft²': 0.3048 ** 2 } },
  modulus3:  { si: 'mm³', us: 'in³', u: { 'm³': 1, 'cm³': 1e-6, 'mm³': 1e-9, 'in³': 0.0254 ** 3 } },
  inertia:   { si: 'mm⁴', us: 'in⁴', u: { 'm⁴': 1, 'cm⁴': 1e-8, 'mm⁴': 1e-12, 'in⁴': 0.0254 ** 4 } },
  force:     { si: 'N', us: 'lbf', u: { N: 1, kN: 1e3, lbf: 4.4482216152605, kip: 4448.2216152605 } },
  lineLoad:  { si: 'N/mm', us: 'lbf/in', u: { 'N/m': 1, 'N/mm': 1e3, 'kN/m': 1e3, 'lbf/in': 4.4482216152605 / 0.0254, 'lbf/ft': 4.4482216152605 / 0.3048 } },
  stress:    { si: 'MPa', us: 'ksi', u: { Pa: 1, kPa: 1e3, MPa: 1e6, GPa: 1e9, psi: 6894.757293168, ksi: 6894757.293168, Msi: 6894757293.168 } },
  moment:    { si: 'N·m', us: 'lbf·in', u: { 'N·m': 1, 'N·mm': 1e-3, 'kN·m': 1e3, 'lbf·in': 0.1129848290276167, 'lbf·ft': 1.3558179483314004 } },
  mass:      { si: 'kg', us: 'lbm', u: { kg: 1, g: 1e-3, lbm: 0.45359237, slug: 14.593902937206364 } },
  stiffness: { si: 'N/mm', us: 'lbf/in', u: { 'N/m': 1, 'N/mm': 1e3, 'kN/mm': 1e6, 'lbf/in': 4.4482216152605 / 0.0254 } },
  accel:     { si: 'g', us: 'g', u: { g: G0, 'm/s²': 1, 'in/s²': 0.0254, 'ft/s²': 0.3048 } },
  frequency: { si: 'Hz', us: 'Hz', u: { Hz: 1, 'rad/s': 1 / (2 * Math.PI), rpm: 1 / 60 } },
  time:      { si: 's', us: 's', u: { s: 1, ms: 1e-3 } },
  angle:     { si: 'deg', us: 'deg', u: { rad: 1, deg: Math.PI / 180 } },
  density:   { si: 'kg/m³', us: 'lbm/in³', u: { 'kg/m³': 1, 'g/cm³': 1e3, 'lbm/in³': 0.45359237 / 0.0254 ** 3, 'lbm/ft³': 0.45359237 / 0.3048 ** 3 } },
  power:     { si: 'kW', us: 'hp', u: { W: 1, kW: 1e3, hp: 745.6998715822702 } },
  none:      { si: '', us: '', u: { '': 1 } },
};

export const toSI = (v, dim, unit) => v * UNITS[dim].u[unit];
export const fromSI = (v, dim, unit) => v / UNITS[dim].u[unit];
export const convert = (v, dim, from, to) => fromSI(toSI(v, dim, from), dim, to);

// ---------- Section properties (x = strong/horizontal axis through centroid) ----------
export function sectionRect(b, h) {
  const A = b * h, Ix = b * h ** 3 / 12, Iy = h * b ** 3 / 12;
  const a = Math.max(b, h), c = Math.min(b, h);
  // Roark torsion constant for a solid rectangle, J = a c^3 [1/3 - 0.21 (c/a)(1 - c^4/(12 a^4))]
  const J = a * c ** 3 * (1 / 3 - 0.21 * (c / a) * (1 - c ** 4 / (12 * a ** 4)));
  return withDerived({ A, Ix, Iy, J, cx: h / 2, cy: b / 2 });
}

export function sectionHollowRect(B, H, t) {
  if (2 * t >= Math.min(B, H)) throw new Error('Wall thickness must be less than half the smaller outside dimension.');
  const b = B - 2 * t, h = H - 2 * t;
  const A = B * H - b * h, Ix = (B * H ** 3 - b * h ** 3) / 12, Iy = (H * B ** 3 - h * b ** 3) / 12;
  // Thin-wall closed section (Bredt): J = 4 Am^2 t / perimeter, on the wall midline
  const Am = (B - t) * (H - t), p = 2 * ((B - t) + (H - t));
  const J = 4 * Am ** 2 * t / p;
  return withDerived({ A, Ix, Iy, J, cx: H / 2, cy: B / 2 });
}

export function sectionCircle(d) {
  const A = Math.PI * d ** 2 / 4, I = Math.PI * d ** 4 / 64;
  return withDerived({ A, Ix: I, Iy: I, J: 2 * I, cx: d / 2, cy: d / 2 });
}

export function sectionTube(D, t) {
  if (2 * t >= D) throw new Error('Wall thickness must be less than the radius.');
  const d = D - 2 * t;
  const A = Math.PI * (D ** 2 - d ** 2) / 4, I = Math.PI * (D ** 4 - d ** 4) / 64;
  return withDerived({ A, Ix: I, Iy: I, J: 2 * I, cx: D / 2, cy: D / 2 });
}

// Doubly symmetric I-beam: flange width b, total depth h, flange thickness tf, web thickness tw.
export function sectionIBeam(b, h, tf, tw) {
  if (2 * tf >= h) throw new Error('Flanges overlap: 2·tf must be less than h.');
  if (tw >= b) throw new Error('Web thickness must be less than flange width.');
  const hw = h - 2 * tf;
  const A = 2 * b * tf + hw * tw;
  const Ix = (b * h ** 3 - (b - tw) * hw ** 3) / 12;
  const Iy = (2 * tf * b ** 3 + hw * tw ** 3) / 12;
  const J = (2 * b * tf ** 3 + (h - tf) * tw ** 3) / 3; // open thin-wall sum of b t^3 / 3
  return withDerived({ A, Ix, Iy, J, cx: h / 2, cy: b / 2 });
}

function withDerived(s) {
  return { ...s, Sx: s.Ix / s.cx, Sy: s.Iy / s.cy, rx: Math.sqrt(s.Ix / s.A), ry: Math.sqrt(s.Iy / s.A) };
}

// ---------- Beams (Euler-Bernoulli, linear elastic, small deflection, prismatic) ----------
// Returns max deflection, max slope, max moment, max shear, and max bending stress (needs c).
export const BEAM_CASES = {
  cantPoint: (L, q, E, I) => ({ delta: q * L ** 3 / (3 * E * I), theta: q * L ** 2 / (2 * E * I), M: q * L, V: q }),
  cantUDL:   (L, q, E, I) => ({ delta: q * L ** 4 / (8 * E * I), theta: q * L ** 3 / (6 * E * I), M: q * L ** 2 / 2, V: q * L }),
  ssPoint:   (L, q, E, I) => ({ delta: q * L ** 3 / (48 * E * I), theta: q * L ** 2 / (16 * E * I), M: q * L / 4, V: q / 2 }),
  ssUDL:     (L, q, E, I) => ({ delta: 5 * q * L ** 4 / (384 * E * I), theta: q * L ** 3 / (24 * E * I), M: q * L ** 2 / 8, V: q * L / 2 }),
  fixedPoint:(L, q, E, I) => ({ delta: q * L ** 3 / (192 * E * I), theta: q * L ** 2 / (64 * E * I), M: q * L / 8, V: q / 2 }),
  fixedUDL:  (L, q, E, I) => ({ delta: q * L ** 4 / (384 * E * I), theta: q * L ** 3 / (72 * Math.sqrt(3) * E * I), M: q * L ** 2 / 12, V: q * L / 2 }),
};

export function beam(caseKey, L, q, E, I, c) {
  const r = BEAM_CASES[caseKey](L, q, E, I);
  return { ...r, sigma: r.M * c / I };
}

// ---------- Single degree of freedom ----------
export const fnFromKM = (k, m) => Math.sqrt(k / m) / (2 * Math.PI);
export const fnFromStaticDeflection = (dst) => Math.sqrt(G0 / dst) / (2 * Math.PI);

// Massless-beam cantilever with tip mass; beam mass added with the Rayleigh factor 33/140.
export function cantileverTipMass(L, E, I, mTip, mBeam = 0) {
  const k = 3 * E * I / L ** 3;
  const mEff = mTip + (33 / 140) * mBeam;
  return { k, mEff, fn: fnFromKM(k, mEff) };
}

// ---------- Random vibration ----------
// Miles' equation: SDOF response to flat base-input ASD (g^2/Hz) at fn. Returns response in g.
export function miles(fn, Q, asd) {
  const grms = Math.sqrt((Math.PI / 2) * fn * Q * asd);
  return { grms, g3sigma: 3 * grms };
}

// Overall Grms of a breakpoint ASD profile, straight lines on log-log axes between points.
export function psdGrms(points) {
  if (points.length < 2) throw new Error('Enter at least two breakpoints.');
  const segs = [];
  let area = 0;
  for (let i = 1; i < points.length; i++) {
    const [f1, a1] = points[i - 1], [f2, a2] = points[i];
    if (!(f2 > f1)) throw new Error(`Frequencies must increase (row ${i + 1}).`);
    if (!(a1 > 0 && a2 > 0)) throw new Error('ASD values must be positive.');
    const n = Math.log(a2 / a1) / Math.log(f2 / f1); // log-log slope
    const segArea = Math.abs(n + 1) < 1e-9
      ? a1 * f1 * Math.log(f2 / f1)
      : a1 * f1 / (n + 1) * ((f2 / f1) ** (n + 1) - 1);
    area += segArea;
    segs.push({ f1, f2, dBperOct: 10 * Math.log10(2) * n, area: segArea });
  }
  return { area, grms: Math.sqrt(area), segs };
}

export function parsePoints(text) {
  return text.split(/\n|;/).map(s => s.trim()).filter(Boolean).map((line, i) => {
    const nums = line.split(/[\s,\t]+/).filter(Boolean).map(Number);
    if (nums.length !== 2 || nums.some(x => !Number.isFinite(x))) throw new Error(`Row ${i + 1}: need "frequency ASD".`);
    return nums;
  });
}

// ---------- Fasteners: short-form torque-preload relation T = K D F ----------
export const torqueFromPreload = (K, D, F) => K * D * F;
export const preloadFromTorque = (K, D, T) => T / (K * D);

// ---------- Margins of safety (aerospace convention) ----------
export function margins(applied, FSy, FSu, Fty, Ftu) {
  return { MSy: Fty / (FSy * applied) - 1, MSu: Ftu / (FSu * applied) - 1 };
}

// ---------- Shaft power / torsion ----------
export function shaft(P, f, D, d = 0) {
  const omega = 2 * Math.PI * f; // f in rev/s (Hz)
  const T = P / omega;
  const J = Math.PI * (D ** 4 - d ** 4) / 32;
  return { T, J, tau: T * (D / 2) / J };
}

// ---------- Structural dynamics: base-excitation transmissibility (SDOF) ----------
// Inputs SI/Hz; base acceleration in Earth g. TR = |abs accel / base accel|.
export function transmissibility({ fn, zeta, f, baseG }) {
  if (!(fn > 0) || !(f > 0) || !(zeta > 0) || !(baseG >= 0)) throw new Error('Need fn > 0, f > 0, ζ > 0, base accel ≥ 0.');
  const r = f / fn, c = 2 * zeta * r, d = 1 - r * r;
  const TR = Math.sqrt((1 + c * c) / (d * d + c * c));
  // H = (1 + j2ζr)/(1 - r² + j2ζr); atan2 keeps the denominator angle valid above r = 1.
  const phase_deg = (Math.atan2(c, 1) - Math.atan2(c, d)) * 180 / Math.PI;
  const r2pk = 2 / (Math.sqrt(1 + 8 * zeta * zeta) + 1); // rationalized: no cancellation at small zeta
  const peak_TR = Math.sqrt((1 + 4 * zeta * zeta * r2pk) / ((1 - r2pk) ** 2 + 4 * zeta * zeta * r2pk));
  const wn = 2 * Math.PI * fn; // |z| = A_base / (wn² |1 - r² + j2ζr|)
  const rel_disp_mm = baseG * G0 / (wn * wn) / Math.sqrt(d * d + c * c) * 1000;
  return { r, TR, phase_deg, resp_g: TR * baseG, rel_disp_mm, peak_TR };
}

// ---------- Structural dynamics: damped free vibration, log decrement (SDOF ring-down) ----------
// Two positive peaks N cycles apart (any one length unit) and the ringing frequency fd (Hz).
export function logDecrement({ fd, x1, xN, N }) {
  if (!(fd > 0) || !(x1 > 0) || !(xN > 0) || !(xN < x1) || !Number.isInteger(N) || N < 1)
    throw new Error('Need fd > 0, first peak > later peak > 0, and N a whole number of cycles ≥ 1.');
  const delta = Math.log(x1 / xN) / N;
  const u = (delta / (2 * Math.PI)) ** 2;           // (δ/2π)²
  const zeta = delta / Math.sqrt(4 * Math.PI ** 2 + delta * delta);
  const s = Math.sqrt(1 + u);                       // = 1/√(1−ζ²)
  const n_half = Math.LN2 / delta;
  return { delta, zeta, fn: fd * s, Q: 1 / (2 * zeta), zeta_approx: delta / (2 * Math.PI),
    approx_err_pct: u / (s + 1) * 100,              // (δ/2π)/ζ − 1 = √(1+u) − 1, cancellation-free
    n_half, t_half: n_half / fd };
}

// Release from rest, normalized: x/x1 after c damped cycles = e^(−δc)[cos 2πc + (δ/2π) sin 2πc].
export const ringdown = (delta, c) => Math.exp(-delta * c) * (Math.cos(2 * Math.PI * c) + delta / (2 * Math.PI) * Math.sin(2 * Math.PI * c));

// Free response of ẍ + 2ζωn·ẋ + ωn²·x = 0 at time t (s) from x(0) = x0, ẋ(0) = v0; fn in Hz.
// x comes back in x0's length unit and v in that unit per second. Drives the animated SDOF rig.
// Closed form for ζ < 1, ζ = 1 and ζ > 1 (t ≥ 0); the ζ ≥ 1 branch is written on the slow root
// so it neither overflows at large t nor cancels near ζ = 1.
export function freeDecay(t, x0, v0, fn, zeta) {
  if (!(fn > 0) || !(zeta >= 0) || !Number.isFinite(fn) || !Number.isFinite(zeta)) throw new Error('Need fn > 0 and ζ ≥ 0.');
  if (![t, x0, v0].every(Number.isFinite) || t < 0) throw new Error('Need finite initial conditions and t ≥ 0.');
  const wn = 2 * Math.PI * fn, a = zeta * wn;
  let c, s;                                         // x = x0·c + (v0 + a·x0)·s, decay already folded in
  if (zeta < 1) {
    const wd = wn * Math.sqrt(1 - zeta * zeta), e = Math.exp(-a * t);
    c = e * Math.cos(wd * t); s = e * Math.sin(wd * t) / wd;
  } else {
    const q = Math.sqrt(zeta * zeta - 1), b = wn * q;           // roots −a ± b
    const e1 = Math.exp(-wn * t / (zeta + q));                  // slow root −a + b = −ωn/(ζ + √(ζ²−1))
    c = e1 * (1 + Math.exp(-2 * b * t)) / 2;                    // e^(−at)·cosh(bt)
    s = b > 0 ? e1 * -Math.expm1(-2 * b * t) / (2 * b) : e1 * t; // e^(−at)·sinh(bt)/b → t·e^(−ωn·t) at ζ = 1
  }
  return { x: x0 * c + (v0 + a * x0) * s, v: v0 * c - (a * v0 + wn * wn * x0) * s };
}

// ---------- Structural dynamics: force-driven SDOF, dynamic amplification and phase ----------
// m·ẍ + c·ẋ + k·x = F0·sin(ωt). SI in: fn, f in Hz, F0 in N, k in N/m. x_static = F0/k and X come back in m.
// DAF = X/x_static = 1/√((1 − r²)² + (2ζr)²); the displacement lags the force by φ = atan2(2ζr, 1 − r²), 0..180°.
// The displacement peak sits at r = √(1 − 2ζ²) and is 1/(2ζ√(1 − ζ²)); for ζ ≥ 1/√2 the curve only falls from
// its static value, so the largest DAF is 1 at r = 0 (no resonant peak).
export function forcedDAF({ fn, zeta, f, F0, k }) {
  if (!(fn > 0) || !(f > 0) || !(zeta > 0) || !(F0 >= 0) || !(k > 0) || ![fn, zeta, f, F0, k].every(Number.isFinite))
    throw new Error('Need fn > 0, f > 0, ζ > 0, F0 ≥ 0, k > 0.');
  const r = f / fn, c = 2 * zeta * r, d = 1 - r * r;
  const DAF = 1 / Math.hypot(d, c), x_static = F0 / k;
  const resonant = zeta < Math.SQRT1_2;
  return { r, x_static, DAF, X: DAF * x_static, phase_lag_deg: Math.atan2(c, d) * 180 / Math.PI,
    resonant, r_peak: resonant ? Math.sqrt(1 - 2 * zeta * zeta) : 0,
    peak_DAF: resonant ? 1 / (2 * zeta * Math.sqrt(1 - zeta * zeta)) : 1 };
}

// ---------- ShakeLab scene drives: SDOF from rest under a sine force or a sine base motion ----------
// Pure closed forms played by docs/sim. Hz in, normalized motion out; t in seconds of physical time.
function driveTerms(t, fn, zeta, f) {
  if (!(fn > 0) || !(f > 0) || !(zeta >= 0) || ![t, fn, zeta, f].every(Number.isFinite) || t < 0)
    throw new Error('Need fn > 0, f > 0, ζ ≥ 0 and t ≥ 0.');
  const r = f / fn, c = 2 * zeta * r, d = 1 - r * r, den = d * d + c * c;
  if (!(den > 0)) throw new Error('Undamped resonance (ζ = 0, f = fn) has no steady state.');
  const w = 2 * Math.PI * f;
  return { r, c, d, D2: 1 / den, w, sin: Math.sin(w * t), cos: Math.cos(w * t) };
}

// Force-driven rig from rest. ẍ + 2ζωn·ẋ + ωn²·x = ωn²·sin(ωt), x(0) = ẋ(0) = 0, so x is in units of
// x_static = F0/k and v in x_static per second. Closed form = steady state + free transient:
//   x_ss = D²[(1 − r²)·sin ωt − 2ζr·cos ωt],  D² = 1/((1 − r²)² + (2ζr)²)   (= DAF·sin(ωt − φ))
//   x = x_ss(t) + freeDecay(t, −x_ss(0), −ẋ_ss(0)),  which covers ζ < 1, ζ = 1 and ζ > 1.
export function forcedResponse(t, fn, zeta, f) {
  const { c, d, D2, w, sin, cos } = driveTerms(t, fn, zeta, f);
  const h = freeDecay(t, c * D2, -w * d * D2, fn, zeta);
  return { x: D2 * (d * sin - c * cos) + h.x, v: w * D2 * (d * cos + c * sin) + h.v };
}

// Base-driven rig in the ground frame, in units of the base amplitude Y: base y = sin(ωt), mass absolute x,
// spring stretch z = x − y. Initial conditions (they match scipy lsim of X/Y = (2ζωn·s + ωn²)/(s² + 2ζωn·s + ωn²)
// from zero state): the mass starts at rest, x(0) = 0 and ẋ(0) = 0, while the base starts at y(0) = 0 already
// moving at ẏ(0) = ω. So z(0) = 0, ż(0) = −ω, and the damper gives the mass ẍ(0) = 2ζωn·ω.
// Relative motion obeys z̈ + 2ζωn·ż + ωn²·z = −ÿ = ω²·sin(ωt):
//   z_ss = r²D²[(1 − r²)·sin ωt − 2ζr·cos ωt],  z = z_ss(t) + freeDecay(t, −z_ss(0), −ω − ż_ss(0)),  x = y + z.
export function baseResponse(t, fn, zeta, f) {
  const { r, c, d, D2, w, sin, cos } = driveTerms(t, fn, zeta, f);
  const g = r * r * D2;
  const h = freeDecay(t, g * c, -w - w * g * d, fn, zeta);
  const z = g * (d * sin - c * cos) + h.x;
  return { y: sin, x: sin + z, z };
}

// ---------- Structural dynamics: half-power bandwidth damping (SDOF FRF peak) ----------
// Peak frequency fr and the half-power frequencies f1 < fr < f2 (|H| = peak/√2), all Hz.
// Exact ζ, fn assume an SDOF displacement (receptance) FRF: r² = 1 − 2ζ² ± 2ζ√(1 − ζ²) at f1, f2.
export function halfPower({ fr, f1, f2 }) {
  if (!(f1 > 0) || !(fr > f1) || !(f2 > fr) || !Number.isFinite(f2))
    throw new Error('Need 0 < f1 < fr < f2 (half-power frequencies either side of the peak).');
  const df = f2 - f1, zeta_hp = df / (2 * fr);
  const rho = (f2 - f1) * (f2 + f1) / (f1 * f1 + f2 * f2);  // (f2² − f1²)/(f1² + f2²) = 2ζ√(1−ζ²)/(1−2ζ²)
  const q = Math.sqrt(1 + rho * rho);
  const z2 = rho * rho / (2 * q * (q + 1));                 // (1 − 1/q)/2 without cancellation
  const zeta = Math.sqrt(z2);
  return { df, Q: fr / df, zeta_hp, zeta, fn: Math.sqrt((f1 * f1 + f2 * f2) / (2 * (1 - 2 * z2))),
    approx_err_pct: (zeta_hp / zeta - 1) * 100, peak_gain: 1 / (2 * zeta * Math.sqrt(1 - z2)) };
}

// SDOF receptance gain k|X/F| at frequency f (Hz).
export const receptanceGain = (fn, zeta, f) => { const r = f / fn; return 1 / Math.sqrt((1 - r * r) ** 2 + (2 * zeta * r) ** 2); };

// ---------- ShakeLab scene drive: quasi-steady sine sweep through resonance (half-power band) ----------
// The forcing frequency climbs linearly from `from`·fn to `to`·fn over `duration` seconds, then the loop restarts.
// QUASI-STEADY: at every instant the response shown is the steady-state one for the current frequency
// (amplitude DAF(r), lag φ(r)). A real sweep this fast would lag behind and ring; this drive does not model that.
//   τ = t mod duration,  f = fn·(from + (to − from)·τ/duration),  r = f/fn
//   θ = 2π∫f dτ = 2π·fn·τ·(from + (to − from)·τ/(2·duration))        integrated forcing phase (rad)
//   amp = DAF(r)/peak DAF  (1 at the displacement peak),  φ = atan2(2ζr, 1 − r²),  inBand = amp ≥ 1/√2
//   force = w·sin θ,  x = w·amp·sin(θ − φ)                            x in units of the peak amplitude
// Loop wrap: θ restarts from 0, so force and x are multiplied by w(τ), a smoothstep that rises 0 → 1 over the
// first `fade` fraction of the loop and falls back to 0 over the last. Both are exactly 0 on each side of the
// wrap, so the rig comes to rest and restarts from rest with no phase jump. amp, phaseDeg and inBand are not faded.
export function sweepState(t, fn, zeta, { duration = 12, from = .5, to = 1.5, fade = .06 } = {}) {
  if (!(fn > 0) || !(zeta > 0) || !(duration > 0) || !(from > 0) || !(to > from) || !(fade >= 0) || !(fade <= .5) || !(t >= 0)
    || ![t, fn, zeta, duration, to].every(Number.isFinite)) throw new Error('Need fn > 0, ζ > 0, t ≥ 0, duration > 0 and 0 < from < to.');
  const tau = t % duration, u = tau / duration, r = from + (to - from) * u;
  const theta = 2 * Math.PI * fn * tau * (from + (to - from) * u / 2);
  const c = 2 * zeta * r, d = 1 - r * r, phi = Math.atan2(c, d);
  const peak = zeta < Math.SQRT1_2 ? 1 / (2 * zeta * Math.sqrt(1 - zeta * zeta)) : 1;   // same peak as forcedDAF
  const amp = 1 / Math.hypot(d, c) / peak;
  const e = fade > 0 ? Math.min(u, 1 - u) / fade : 1, w = e < 1 ? e * e * (3 - 2 * e) : 1;
  return { f: fn * r, r, amp, phaseDeg: phi * 180 / Math.PI, x: w * amp * Math.sin(theta - phi), force: w * Math.sin(theta),
    inBand: amp >= Math.SQRT1_2, theta, w, u };
}

// ---------- Structural dynamics: dynamic load factor (DLF) of an SDOF under one force pulse ----------
// m·ẍ + c·ẋ + k·x = F(t) from rest, underdamped (0 ≤ ζ < 1). Pulses of amplitude F0 and duration td:
//   rect      F = F0            for t < td, 0 after
//   halfsine  F = F0·sin(πt/td) for t < td, 0 after
//   ramp      F = F0·t/td       for t < td, F0 after (finite-rise step, held)
// DLF = max over t ≥ 0 of x(t)/x_static, x_static = F0/k. Everything below is the exact piecewise solution
// (Duhamel integral done analytically), no time stepping. Internally time is in periods T = 1/fn and
// displacement in x_static, so ωn = 2π.
export const PULSES = ['rect', 'halfsine', 'ramp'];
export const PULSE_MAX_RATIO = 2000;   // largest td/T accepted for the half-sine

// (e^z − 1)/z for complex z = u + iv, accurate near z = 0 (returns [re, im]).
function expm1Over(u, v) {
  const m = u * u + v * v;
  if (m < 1e-300) return [1, 0];
  const eu = Math.expm1(u), h = Math.sin(v / 2), re = eu * Math.cos(v) - 2 * h * h, im = (eu + 1) * Math.sin(v);
  return [(re * u + im * v) / m, (im * u - re * v) / m];
}

// [x, v] while the pulse is still rising or on (0 ≤ t ≤ td), from rest.
function pulseForced(kind, t, td, zeta) {
  const w = 2 * Math.PI, a = zeta * w;
  if (kind === 'rect') { const h = freeDecay(t, 1, 0, 1, zeta); return [1 - h.x, -h.v]; }          // step response
  if (kind === 'ramp') {                                   // particular (t − 2ζ/ω)/td plus the free response that cancels it at t = 0
    const c = 2 * zeta / w, h = freeDecay(t, c / td, -1 / td, 1, zeta);
    return [(t - c) / td + h.x, 1 / td + h.v];
  }
  // Half-sine: x = (ω²/ωd)·Im I, I = ∫₀ᵗ sin(Ωτ)·e^{s(t−τ)} dτ, s = −a + iωd, Ω = π/td.
  // I = e^{st}·t·[φ((iΩ − s)t) − φ((−iΩ − s)t)]/(2i) with φ(z) = (e^z − 1)/z, which stays exact at resonance
  // (Ω = ωd, ζ → 0) where the textbook steady-state-plus-transient form divides zero by zero. ẋ = (ω²/ωd)·Im(s·I).
  const wd = w * Math.sqrt(1 - zeta * zeta), W = Math.PI / td, e = Math.exp(-a * t), er = e * Math.cos(wd * t), ei = e * Math.sin(wd * t);
  // G = e^{st}·[φ(z₊) − φ(z₋)], z± = (a + i(±Ω − ωd))·t. For a·t > 1 use e^{st}·φ(z) = (e^{±iΩt} − e^{st})/z
  // (bounded; the product form overflows to ∞·0 = NaN once a·t > ~700).
  const g = (sg) => {
    const u = a * t, v = (sg * W - wd) * t;
    if (u <= 1) { const f = expm1Over(u, v); return [er * f[0] - ei * f[1], er * f[1] + ei * f[0]]; }
    const nr = Math.cos(sg * W * t) - er, ni = Math.sin(sg * W * t) - ei, m = u * u + v * v;
    return [(nr * u + ni * v) / m, (ni * u - nr * v) / m];
  };
  const gp = g(1), gm = g(-1), Gr = gp[0] - gm[0], Gi = gp[1] - gm[1];
  const Ir = t * Gi / 2, Ii = -t * Gr / 2;
  return [w * w / wd * Ii, w * w / wd * (wd * Ir - a * Ii)];
}

// [x, v] at any t ≥ 0: forced part up to td, then free vibration about the final load (0, or 1 for the held ramp).
function pulseState(kind, t, td, zeta) {
  if (t < td) return pulseForced(kind, t, td, zeta);
  const [x1, v1] = pulseForced(kind, td, td, zeta), eq = kind === 'ramp' ? 1 : 0, h = freeDecay(t - td, x1 - eq, v1, 1, zeta);
  return [eq + h.x, h.v];
}

function pulseArgs(kind, tdOverT, zeta) {
  if (!PULSES.includes(kind)) throw new Error('Pulse type must be rect, halfsine or ramp.');
  if (!(tdOverT > 0) || !(zeta >= 0) || !(zeta < 1) || !Number.isFinite(tdOverT)) throw new Error('Need td > 0, fn > 0 and 0 ≤ ζ < 1 (underdamped).');
  // The half-sine peak search costs 64 velocity evaluations per period of pulse: stop before it can freeze a page.
  if (kind === 'halfsine' && tdOverT > PULSE_MAX_RATIO) throw new Error(`Half-sine td/T above ${PULSE_MAX_RATIO} is not supported: that load is quasi-static (DLF within 0.03% of 1).`);
}

// Scene drive and time plot. t and td in periods T; returns x/x_static, ẋ·T/x_static and F/F0.
export function pulseResponse(t, kind, tdOverT, zeta) {
  pulseArgs(kind, tdOverT, zeta);
  if (!(t >= 0) || !Number.isFinite(t)) throw new Error('Need t ≥ 0.');
  const [x, v] = pulseState(kind, t, tdOverT, zeta), on = t < tdOverT;
  const F = kind === 'rect' ? (on ? 1 : 0) : kind === 'halfsine' ? (on ? Math.sin(Math.PI * t / tdOverT) : 0) : on ? t / tdOverT : 1;
  return { x, v, F };
}

// Largest x/x_static over all t ≥ 0, when it happens (in periods) and whether that is during the pulse ("primary",
// t < td) or after it ("residual"). Candidates are the stationary points:
//   during  rect: first overshoot of the step response at π/ωd; ramp: none (ẋ ≥ 0 while the load rises);
//           half-sine: every + → − sign change of ẋ, bracketed on a T/64 (or td/64) grid and bisected;
//   after   free vibration about the final load: ωd·s = atan2(ωd·v1, a·v1 + ω²·x1) + kπ, the first two with s ≥ 0,
//           and the pulse end itself. Later free peaks are never larger.
// Ties (undamped peaks repeat) go to the earliest time.
export function pulsePeak(kind, tdOverT, zeta) {
  pulseArgs(kind, tdOverT, zeta);
  const td = tdOverT, w = 2 * Math.PI, a = zeta * w, wd = w * Math.sqrt(1 - zeta * zeta), eq = kind === 'ramp' ? 1 : 0;
  const times = [];
  if (kind === 'rect' && Math.PI / wd < td) times.push(Math.PI / wd);
  if (kind === 'halfsine') {
    const n = Math.ceil(64 * Math.max(1, td)), vel = (t) => pulseForced(kind, t, td, zeta)[1];
    let lo = td / n, vlo = vel(lo);
    for (let i = 2; i <= n; i++) {
      const hi = td * i / n, vhi = vel(hi);
      if (vlo > 0 && vhi <= 0) { let p = lo, m = hi; for (let j = 0; j < 60; j++) { const mid = (p + m) / 2; if (vel(mid) > 0) p = mid; else m = mid; } times.push((p + m) / 2); }
      lo = hi; vlo = vhi;
    }
  }
  const [x1, v1] = pulseForced(kind, td, td, zeta), s0 = Math.atan2(wd * v1, a * v1 + w * w * (x1 - eq)) / wd;
  times.push(td);
  if (!Number.isFinite(s0)) throw new Error('Pulse response is not finite for these inputs.');
  for (let k = 0, found = 0; found < 2; k++) { const s = s0 + k * Math.PI / wd; if (s > 0) { times.push(td + s); found++; } }
  let best = null;
  for (const t of times.filter(t => t < td || t >= td).sort((p, q) => p - q)) {
    const x = pulseState(kind, Math.min(t, t < td ? td * (1 - 1e-16) : t), td, zeta)[0];
    if (!best || x > best.DLF + 1e-12 * Math.max(1, Math.abs(best.DLF))) best = { DLF: x, t_peak_over_T: t };
  }
  return { ...best, phase: best.t_peak_over_T < td ? 'primary' : 'residual' };
}

// SI in: td in s, fn in Hz, F0 in N, k in N/m. x_static and x_max come back in m, T and t_peak in s, F_eq in N.
// kind: 'rect' | 'halfsine' | 'ramp' (ramp: td is the rise time, then the load is held at F0).
export function dlfPulse({ kind, td, fn, zeta = 0, F0, k }) {
  if (!(td > 0) || !(fn > 0) || !(F0 >= 0) || !(k > 0) || ![td, fn, F0, k].every(Number.isFinite)) throw new Error('Need td > 0, fn > 0, F0 ≥ 0, k > 0.');
  const T = 1 / fn, td_over_T = td * fn, peak = pulsePeak(kind, td_over_T, zeta), x_static = F0 / k;
  return { T, td_over_T, DLF: peak.DLF, x_static, x_max: peak.DLF * x_static, t_peak: peak.t_peak_over_T * T,
    phase: peak.phase, primary: peak.phase === 'primary', F_eq: peak.DLF * F0 };
}

// ---------- srs: shock response spectrum of a base-acceleration pulse (Smallwood ramp-invariant filter) ----------
// Animated quantity: ABSOLUTE acceleration of an SDOF mass (fn, Q = 1/(2ζ)) riding a base that accelerates a(t).
// The recursion is exact when a(t) is straight lines between samples; the only error is how finely the pulse
// is sampled. Coefficients follow Smallwood's 1981 ramp-invariant form (written from memory, not re-read);
// they are verified numerically against scipy lsim on the same samples in tests/refs/srs.json.
// Units: SI. Acceleration m/s², time s, frequency Hz.
export const SRS_PULSES = ['half_sine', 'haversine', 'sawtooth'];   // sawtooth = terminal peak

export function srsPulseValue(shape, t, A, T) {
  if (!(t >= 0) || t >= T) return 0;
  if (shape === 'half_sine') return A * Math.sin(Math.PI * t / T);
  if (shape === 'haversine') return A * .5 * (1 - Math.cos(2 * Math.PI * t / T));
  if (shape === 'sawtooth') return A * t / T;
  throw new RangeError(`unknown pulse shape ${shape}`);
}

export function smallwoodCoeffs(fn, Q, dt) {
  if (!(fn > 0 && Number.isFinite(fn))) throw new RangeError('fn must be > 0');
  if (!(dt > 0 && Number.isFinite(dt))) throw new RangeError('dt must be > 0');
  if (!(Q > .5 && Number.isFinite(Q))) throw new RangeError('Q must be > 0.5 (underdamped)');
  const wn = 2 * Math.PI * fn, zeta = 1 / (2 * Q), wd = wn * Math.sqrt(1 - zeta * zeta);
  const E = Math.exp(-zeta * wn * dt), K = wd * dt, C = E * Math.cos(K), Sp = E * Math.sin(K) / K;
  return { b0: 1 - Sp, b1: 2 * (Sp - C), b2: E * E - Sp, a1: -2 * C, a2: E * E };
}

// Peak absolute acceleration of one oscillator over the whole record (starts at rest).
export function srsFilter(accel, dt, fn, Q) {
  const { b0, b1, b2, a1, a2 } = smallwoodCoeffs(fn, Q, dt);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0, pos = 0, neg = 0;
  for (let i = 0; i < accel.length; i++) {
    const x = accel[i];
    if (!Number.isFinite(x)) throw new RangeError(`acceleration sample ${i} is not finite`);
    const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    if (y > pos) pos = y;
    if (-y > neg) neg = -y;
    x2 = x1; x1 = x; y2 = y1; y1 = y;
  }
  return { maximax: Math.max(pos, neg), pos, neg };
}

// SRS of a named pulse. Sampling rule (shared with the scipy reference): a_i = pulse(i/fs), i = 0..round(tEnd·fs).
// Defaults: 100 samples per cycle of the fastest oscillator or of the pulse, and one full cycle of the
// slowest oscillator after the pulse so the residual peak is captured.
export function srsPulse({ shape, A, T, Q, fn, fs, tEnd }) {
  if (!SRS_PULSES.includes(shape)) throw new RangeError(`unknown pulse shape ${shape}`);
  if (!(Number.isFinite(A) && T > 0 && Number.isFinite(T))) throw new RangeError('A must be finite and T > 0');
  if (!(Array.isArray(fn) && fn.length && fn.every(f => f > 0 && Number.isFinite(f)))) throw new RangeError('fn must be a non-empty list of positive frequencies');
  fs = fs ?? 100 * Math.max(Math.max(...fn), 1 / T);
  tEnd = tEnd ?? T + 1 / Math.min(...fn);
  if (!(fs > 0 && tEnd > T)) throw new RangeError('fs must be > 0 and tEnd must extend past the pulse');
  const n = Math.round(tEnd * fs) + 1;
  if (n > 5e6) throw new RangeError('record too long: narrow the frequency range');
  const accel = new Float64Array(n);
  for (let i = 0; i < n; i++) accel[i] = srsPulseValue(shape, i / fs, A, T);
  const out = { fn: [...fn], fs, tEnd, maximax: [], pos: [], neg: [] };
  for (const f of fn) { const p = srsFilter(accel, 1 / fs, f, Q); out.maximax.push(p.maximax); out.pos.push(p.pos); out.neg.push(p.neg); }
  return out;
}

// Spectrum on a log grid, including both endpoints and the requested probe frequency.
export function srsSpectrum({ A, T, Q, low, high, probe }, shape) {
  if (!(A > 0 && A < 1e12 && T >= 1e-9 && T <= 1e5))
    throw new RangeError('Use a positive pulse below 1e12 m/s² and a duration from 1 ns to 100,000 s.');
  if (!(low > 0 && high > low && probe >= low && probe <= high && Number.isFinite(high)))
    throw new RangeError('Enter a positive frequency range with the probe inside it.');
  if (!(Q > .5 && Number.isFinite(Q))) throw new RangeError('Q must exceed 0.5.');
  const fs = 100 * Math.max(high, 1 / T);
  if ((T + 1 / low) * fs > 100000)
    throw new RangeError('Narrow the frequency range or change the duration (100,000 sample limit).');
  const fn = Array.from({ length: 49 }, (_, i) => i === 48 ? high : low * (high / low) ** (i / 48));
  if (!fn.includes(probe)) fn.push(probe);
  fn.sort((a, b) => a - b);
  const curve = srsPulse({ shape, A, T, Q, fn, fs });
  const i = fn.indexOf(probe);
  return { curve, shape, positive: curve.pos[i], negative: curve.neg[i], peak: curve.maximax[i] };
}

// Integrate relative displacement z in the accelerating base frame for the animated probe.
// RK4 on each linear input segment. Absolute mass acceleration follows from spring and damper forces.
export function srsMotion({ pulse, A, T, Q, fn, fs }) {
  const shape = SRS_PULSES[pulse], w = 2 * Math.PI * fn, k = w * w, c = w / Q;
  const dt = 1 / fs, count = Math.ceil((T + 3 / fn) * fs) + 1;
  if (!shape || !(Q > .5 && A > 0 && T > 0 && fn > 0 && fs >= 99.99 * Math.max(fn, 1/T)) ||
      !Number.isSafeInteger(count) || count > 300005) throw new RangeError('Invalid animation record.');
  const disp = new Float64Array(count), accel = new Float64Array(count);
  let z = 0, v = 0, base = 0, travel = 0;
  for (let i = 1; i < count; i++) {
    const end = srsPulseValue(shape, i / fs, A, T), mid = (base + end) / 2;
    const a1 = -k*z - c*v - base, v2 = v + dt*a1/2;
    const a2 = -k*(z + dt*v/2) - c*v2 - mid, v3 = v + dt*a2/2;
    const a3 = -k*(z + dt*v2/2) - c*v3 - mid, v4 = v + dt*a3;
    const a4 = -k*(z + dt*v3) - c*v4 - end;
    z += dt * (v + 2*v2 + 2*v3 + v4) / 6;
    v += dt * (a1 + 2*a2 + 2*a3 + a4) / 6;
    base = end; disp[i] = z; accel[i] = -k*z - c*v;
    travel = Math.max(travel, Math.abs(z));
  }
  return { disp, accel, travel, duration: (count - 1) / fs };
}
