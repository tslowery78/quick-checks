import test from 'node:test';
import assert from 'node:assert/strict';
import { timeScale, timeLabel, peakTravel, simParamsFor } from '../docs/sim/support.js';
import { freeDecay, forcedResponse, baseResponse } from '../docs/calcs.js';
test('playback frequency stays within 0.4–1.5 Hz; labels distinguish speedup', () => {
  for (const f of [.01,.2,.4,1,1.5,10,1000]) assert.equal(f / timeScale(f), Math.min(1.5, Math.max(.4, f)));
  assert.equal(timeLabel(1), 'real time ×1'); assert.equal(timeLabel(10), 'slow-mo ×10'); assert.equal(timeLabel(.25), 'fast ×4');
});
test('initial conditions in every damping branch; undamped energy hand check', () => {
  for (const z of [0,.05,1-1e-9,1,1+1e-9,2,20]) assert.deepEqual(freeDecay(0,-4,300,2,z), {x:-4,v:300});
  const w = 2*Math.PI*2, energy = 300**2 + w*w*16;
  for (const t of [.1,.3,1,10]) { const {x,v} = freeDecay(t,-4,300,2,0); assert.ok(Math.abs((v*v+w*w*x*x)/energy-1)<1e-12); }
  for (const args of [[-1,1,0,2,.1],[NaN,1,0,2,.1],[1,Infinity,0,2,.1],[1,1,NaN,2,.1]]) assert.throws(()=>freeDecay(...args));
});
test('peakTravel bounds the from-rest motion the driven rigs must fit on screen', () => {
  const forced = (fn, zeta, f, steady) => peakTravel(t => forcedResponse(t, fn, zeta, f).x, fn, zeta, f, steady);
  const stretch = (fn, zeta, f, steady) => peakTravel(t => baseResponse(t, fn, zeta, f).z, fn, zeta, f, steady);
  // Resonance, ζ = 0.05: builds to the steady amplitude 1/(2ζ) = 10 and never overshoots it.
  const res = forced(10, .05, 10, 10); assert.ok(res >= 10 && res < 10.2, `resonance ${res}`);
  // Static follow: ≈ 1 (plus a little start-up ripple). Never below the steady amplitude handed in.
  const slow = forced(10, .05, .1, 1); assert.ok(slow >= 1 && slow < 1.1, `static ${slow}`);
  // High r, light damping: the start-up transient r/(r² − 1) rides on the steady 1/(r² − 1), so the bound is 1/(r − 1) = 0.111,
  // ten times the steady amplitude. The transient must be the one that sets scale.
  const fast = forced(1, .01, 10, 1 / 99); assert.ok(fast > .1 && fast <= 1 / 9, `high r ${fast}`);
  // Base drive at r = 2, ζ = 0.05: steady stretch r²·D = 1.33; the from-rest start overshoots it, bounded by twice.
  const z = stretch(10, .05, 20, 4 / Math.hypot(3, .2)); assert.ok(z >= 1.33 && z < 2.7, `stretch ${z}`);
  // Dense brute force over the same build-up. 16 samples per fast period can miss a crest by at most 1 − cos(π/16) = 1.9 %.
  let brute = 0; for (let i = 0; i <= 40000; i++) brute = Math.max(brute, Math.abs(baseResponse(i * 2e-4, 10, .05, 20).z));
  assert.ok(z >= brute * Math.cos(Math.PI / 16) && z <= brute + 1e-12, `stretch ${z} vs brute ${brute}`);
  for (const zeta of [.001, .3, 1, 4]) for (const f of [.02, 1, 3, 500]) assert.ok(Number.isFinite(forced(1, zeta, f, 0)) && Number.isFinite(stretch(1, zeta, f, 0)));
});
test('simParamsFor maps calculator inputs and results to each drive', () => {
  const si = { fd: 9.9875, fn: 10, zeta: .05, f: 20, fr: 9.975, f1: 9.461, f2: 10.464 }, res = { zeta: .0502, fn: 10.001 };
  assert.deepEqual(simParamsFor('freeDecay', si, res), { fd: 9.9875, zeta: .0502, fn: 10.001 });   // measured fd, computed ζ and fn
  assert.deepEqual(simParamsFor('freeDecay', { k: 2e5, m: 5 }, { fn: 31.831, T: 1 / 31.831, k: 2e5 }), { fd: 31.831, zeta: 0, fn: 31.831 });   // undamped sdof
  assert.deepEqual(simParamsFor('forced', si, res), { fn: 10, zeta: .05, f: 20 });                 // as entered
  assert.deepEqual(simParamsFor('base', si, res), { fn: 10, zeta: .05, f: 20 });
  assert.deepEqual(simParamsFor('sweep', si, res), { fn: 10.001, zeta: .0502, fr: 9.975, f1: 9.461, f2: 10.464 });   // computed fn, ζ; entered markers
  // pulse: shape as its index in PULSES (the iOS host can only send numbers), td/T from the result, ζ and fn as entered.
  const hit = { kind: 'halfsine', td_over_T: .8, zeta: .0502, fn: 10.001 };
  assert.deepEqual(simParamsFor('pulse', si, hit), { pulse: 1, tdOverT: .8, zeta: .05, fn: 10 });
  assert.deepEqual(['rect', 'halfsine', 'ramp'].map(kind => simParamsFor('pulse', si, { ...hit, kind }).pulse), [0, 1, 2]);
  assert.equal(simParamsFor('pulse', si, { ...hit, kind: 'saw' }).pulse, -1);                       // unknown shape: the scene rejects index -1
});
