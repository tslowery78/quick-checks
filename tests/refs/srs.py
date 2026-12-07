#!/usr/bin/env python3
"""Reference values for the ShakeLab "SRS of a pulse" calculator.

Quantity checked: absolute-acceleration shock response spectrum (primary + residual)
of a base-acceleration pulse on an SDOF oscillator, damping from Q = 1/(2*zeta).

  relative motion   z'' + 2*zeta*wn*z' + wn^2*z = -a_base(t)
  absolute accel    x'' = -(2*zeta*wn*z' + wn^2*z)

Two references, neither uses the Smallwood ramp-invariant recursion:
  pwl        scipy.signal.lsim on the SAME sampled pulse (straight lines between samples,
             state-space matrix exponential). The ramp-invariant filter is exact for a
             piecewise-linear input, so the calculator must match this to round-off.
  continuous scipy.integrate.solve_ivp (DOP853, tight tolerances) on the analytic pulse.
             The calculator differs from this only by sampling error.

Sampling rule shared with the calculator: a_i = pulse(i/fs), i = 0 .. round(t_end*fs).

Units: SI. Acceleration m/s^2, time s, frequency Hz.
"""
import argparse
import json
import math

import numpy as np
from scipy.integrate import solve_ivp
from scipy.signal import lsim

G0 = 9.80665  # m/s^2, Earth-standard g


def pulse_value(shape, t, amp, dur):
    """Base acceleration of the pulse at time t (scalar)."""
    if t < 0.0 or t >= dur:
        return 0.0
    if shape == "half_sine":
        return amp * math.sin(math.pi * t / dur)
    if shape == "haversine":
        return amp * 0.5 * (1.0 - math.cos(2.0 * math.pi * t / dur))
    if shape == "sawtooth":  # terminal-peak sawtooth
        return amp * t / dur
    raise ValueError(f"unknown pulse shape {shape}")


def state_space(fn, q):
    wn = 2.0 * math.pi * fn
    zeta = 1.0 / (2.0 * q)
    a = np.array([[0.0, 1.0], [-wn * wn, -2.0 * zeta * wn]])
    b = np.array([[0.0], [-1.0]])
    c = np.array([[-wn * wn, -2.0 * zeta * wn]])
    d = np.array([[0.0]])
    return a, b, c, d


def peaks(y):
    return {"maximax": float(np.max(np.abs(y))), "pos": float(np.max(y)), "neg": float(np.max(-y))}


def srs_pwl(shape, amp, dur, q, fs, t_end, fn):
    n = int(round(t_end * fs)) + 1
    t = np.arange(n) / fs
    u = np.array([pulse_value(shape, ti, amp, dur) for ti in t])
    _, y, _ = lsim(state_space(fn, q), u, t, interp=True)
    return peaks(y)


def srs_continuous(shape, amp, dur, q, fn):
    a, _, c, _ = state_space(fn, q)
    pts_per_cycle = 2000
    step = min(1.0 / fn, dur) / pts_per_cycle

    def rhs_forced(t, x):
        return a @ x + np.array([0.0, -pulse_value(shape, min(t, dur * (1 - 1e-15)), amp, dur)])

    def rhs_free(t, x):
        return a @ x

    scale = amp / (2.0 * math.pi * fn) ** 2
    opts = dict(method="DOP853", rtol=1e-11, atol=[1e-13 * scale, 1e-13 * scale * 2 * math.pi * fn])
    t1 = np.linspace(0.0, dur, int(math.ceil(dur / step)) + 1)
    s1 = solve_ivp(rhs_forced, (0.0, dur), [0.0, 0.0], t_eval=t1, max_step=step * 50, **opts)
    free_len = 1.25 / fn  # damped residual peaks inside the first cycle after the pulse
    t2 = np.linspace(dur, dur + free_len, int(math.ceil(free_len / step)) + 1)
    s2 = solve_ivp(rhs_free, (dur, dur + free_len), s1.y[:, -1], t_eval=t2, max_step=step * 50, **opts)
    y = np.concatenate([(c @ s1.y).ravel(), (c @ s2.y).ravel()])
    return peaks(y)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--out", default="srs.json")
    args = ap.parse_args()

    amp = 50.0 * G0
    dur = 0.011
    fs = 100000.0
    fns = [10.0, 20.0, 50.0, 0.8 / dur, 100.0, 200.0, 500.0, 1000.0, 2000.0]
    t_end = dur + 1.0 / min(fns)
    setups = [("half_sine", 10.0), ("half_sine", 5.0), ("half_sine", 50.0),
              ("haversine", 10.0), ("sawtooth", 10.0)]
    cases = []
    for shape, q in setups:
        pwl = [srs_pwl(shape, amp, dur, q, fs, t_end, fn) for fn in fns]
        con = [srs_continuous(shape, amp, dur, q, fn) for fn in fns]
        cases.append({
            "pulse": shape, "A": amp, "T": dur, "Q": q, "fs": fs, "t_end": t_end, "fn": fns,
            "pwl": {k: [p[k] for p in pwl] for k in ("maximax", "pos", "neg")},
            "continuous": {k: [p[k] for p in con] for k in ("maximax", "pos", "neg")},
        })
        worst = max(abs(p["maximax"] / c["maximax"] - 1.0) for p, c in zip(pwl, con))
        print(f"{shape:10s} Q={q:4.0f}  maximax/A = "
              + " ".join(f"{p['maximax'] / amp:6.3f}" for p in pwl)
              + f"   worst pwl-vs-continuous {worst:.2e}")

    # Hand checks on the 11 ms half-sine, Q = 10 (fail loudly if the physics is off).
    hs = cases[0]
    ratio = [v / amp for v in hs["pwl"]["maximax"]]
    # 1) Stiff oscillator rides the base: SRS -> peak input.
    assert abs(ratio[fns.index(2000.0)] - 1.0) < 0.03, ratio
    # 2) Soft oscillator sees an impulse: undamped bound is wn * dV, dV = 2*A*T/pi.
    bound = 2.0 * math.pi * 10.0 * (2.0 * dur / math.pi)
    assert 0.85 * bound < ratio[fns.index(10.0)] < bound, (ratio[0], bound)
    # 3) Undamped half-sine peaks at about 1.77 near fn*T = 0.8; Q = 10 sits a little below.
    assert 1.5 < ratio[3] < 1.77, ratio[3]
    print(f"hand checks pass: stiff {ratio[-1]:.3f} (->1), soft {ratio[0]:.3f} "
          f"(bound {bound:.3f}), peak {ratio[3]:.3f} (<1.77)")

    meta = {"units": "SI: m/s^2, s, Hz", "g0": G0,
            "sampling": "a_i = pulse(i/fs), i = 0..round(t_end*fs)",
            "methods": {"pwl": "scipy.signal.lsim interp=True", "continuous": "solve_ivp DOP853"}}
    with open(args.out, "w") as f:
        json.dump({"meta": meta, "cases": cases}, f, indent=1)
    print("wrote", args.out)


if __name__ == "__main__":
    main()
