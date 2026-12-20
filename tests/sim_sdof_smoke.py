"""Browser checks for the SDOF natural-frequency scene (undamped freeDecay on sdofRig)."""
import math
from io import BytesIO
from PIL import Image, ImageChops

BASE = 'http://localhost:8765/'


def run_sdof_checks(p):
    errors = []
    b = p.chromium.launch()
    pg = b.new_page(viewport={'width': 390, 'height': 844}, reduced_motion='reduce')
    pg.on('console', lambda m: m.type == 'error' and errors.append(m.text))
    pg.on('pageerror', lambda e: errors.append(str(e)))

    def snap():
        return pg.evaluate("window.__simState?.()")

    pg.goto(BASE)
    pg.evaluate("localStorage.setItem('unitSystem','si')")
    pg.goto(BASE + '#/sdof')
    pg.reload()
    pg.locator('.sim-panel').scroll_into_view_if_needed()
    pg.wait_for_function("window.__simState?.()?.renderer === 'webgl'")
    pg.wait_for_timeout(150)

    # SI defaults (km: 200 N/mm, 5 kg -> fn 31.83 Hz, T 0.03142 s, k 200 N/mm)
    shown = [o.inner_text() for o in pg.locator('.out:not([hidden]) output').all()]
    assert shown == ['31.83', '0.03142', '200'], f'unexpected SI defaults: {shown}'

    s0 = snap()
    assert s0['pixelRange'] >= 12
    assert s0['vertices'] <= 3000
    assert s0['params']['zeta'] == 0
    assert abs(s0['params']['fn'] - 31.8309886) < 1e-4
    # Under Reduce Motion, rig begins at rest and camera stays still.
    assert s0['massY'] == 0 and s0['x0'] == 0
    cam0 = s0['camera']
    pg.wait_for_timeout(250)
    assert snap()['camera'] == cam0, 'Reduce Motion must suppress automatic camera motion'
    assert '31.8 Hz' in pg.locator('.sim-hud').inner_text() and 'ζ 0' in pg.locator('.sim-hud').inner_text()

    # Deliberate "Bounce it" moves the mass while the camera stays fixed; matches exact cos(2*pi*fn*t).
    pg.locator('#sim-release').click()
    pg.wait_for_function("Math.abs(window.__simState().massY) > 0.05")
    first = Image.open(BytesIO(pg.locator('canvas.sim').screenshot())).convert('RGB')
    pg.wait_for_timeout(350)
    second = Image.open(BytesIO(pg.locator('canvas.sim').screenshot())).convert('RGB')
    box = (0, 0, first.width, first.height - 40)
    assert ImageChops.difference(first.crop(box), second.crop(box)).getbbox(), '3D scene pixels did not change after Bounce it'
    s1 = snap()
    assert s1['camera'] == cam0, 'Bounce it moved camera instead of mass'
    expected_x = s1['x0'] * math.cos(2 * math.pi * s1['params']['fn'] * s1['time'])
    assert abs(s1['x'] - expected_x) < 1e-6, f"undamped motion mismatch: {s1['x']} vs {expected_x}"
    pg.wait_for_function("window.__simState().peaks >= 1", timeout=5000)

    # Capture clean WebGL scene screenshot while bouncing.
    pg.locator('.sim-panel').scroll_into_view_if_needed()
    pg.screenshot(path='screenshots/sdof-sim.png')

    # Direct drag on mass block + ±40% clamp.
    pg.evaluate("document.querySelector('.sim-panel').__sim.release(0)")
    pg.wait_for_timeout(120)
    mass = snap()['massScreen']
    pg.mouse.move(mass['x'], mass['y'])
    pg.mouse.down()
    assert snap()['dragging'], 'raycast did not pick mass on sdof'
    pg.mouse.move(mass['x'], mass['y'] + 230, steps=10)
    assert abs(snap()['x'] - 0.4 * 1.65) < 1e-10, 'drag clamp failed'
    pg.mouse.up()
    assert not snap()['dragging'] and abs(snap()['x0'] - 0.4 * 1.65) < 1e-10

    # Demo canvas non-blank and updates across modes (km -> sag -> cant) and input edits.
    demo_sig = "document.querySelector('canvas.demo').toDataURL()"
    sig_km = pg.evaluate(demo_sig)
    assert pg.evaluate("(() => { const c = document.querySelector('canvas.demo'); const d = c.getContext('2d').getImageData(0,0,c.width,c.height).data; let n=0; for(let i=3;i<d.length;i+=4) if(d[i]) n++; return n; })()") > 1000
    pg.locator('.modes button', has_text='Static deflection').click()
    pg.wait_for_timeout(120)
    assert pg.locator('.out:not([hidden]) output').all_inner_texts() == ['31.52', '0.03172']
    assert abs(snap()['params']['fn'] - 31.5217609) < 1e-4
    assert snap()['x0'] == 0 and snap()['massY'] == 0, 'Reduce Motion must not auto-bounce on mode change'
    assert pg.evaluate(demo_sig) != sig_km
    pg.locator('.modes button', has_text='Cantilever').click()
    pg.wait_for_timeout(120)
    assert pg.locator('.out:not([hidden]) output').all_inner_texts() == ['36.12', '0.02769', '54.53']
    assert abs(snap()['params']['fn'] - 36.115745) < 1e-4
    assert snap()['x0'] == 0 and snap()['massY'] == 0, 'Reduce Motion must not auto-bounce on Cantilever mode'

    # Invalid input disables Bounce it, hides demo, resets mass; valid input recovers.
    pg.locator('.modes button', has_text='Stiffness and mass').click()
    pg.locator('.row:has-text("Stiffness k") input').fill('0')
    pg.wait_for_timeout(100)
    assert pg.locator('#sim-release').is_disabled()
    assert pg.locator('canvas.demo').is_hidden()
    assert snap()['x'] == 0
    pg.locator('.row:has-text("Stiffness k") input').fill('200')
    pg.wait_for_timeout(100)
    assert not pg.locator('#sim-release').is_disabled()
    assert pg.locator('canvas.demo').is_visible()
    assert snap()['x0'] == 0 and snap()['massY'] == 0, 'Reduce Motion must not auto-bounce on valid recovery'

    # Offscreen pause and resume.
    pg.locator('.sim-panel').scroll_into_view_if_needed()
    pg.wait_for_timeout(100)
    pg.evaluate('window.scrollTo(0, document.documentElement.scrollHeight)')
    pg.wait_for_function("document.querySelector('.sim-panel').getBoundingClientRect().bottom < 0")
    pg.wait_for_function("!window.__simState().visible && !window.__simState().active")
    paused = snap()
    assert not paused['visible'] and not paused['active']
    pg.wait_for_timeout(200)
    assert snap()['frames'] == paused['frames']
    pg.locator('.sim-panel').scroll_into_view_if_needed()
    pg.wait_for_function("n => window.__simState().frames > n", arg=paused['frames'])

    # Repeated navigation disposes old instances cleanly.
    pg.evaluate('window.oldSdof = []')
    for _ in range(3):
        pg.evaluate("oldSdof.push(document.querySelector('.sim-panel').__sim); location.hash='#/units'")
        pg.wait_for_function("!window.__simState")
        assert pg.evaluate("oldSdof.every(s => s.snapshot().disposed && !s.snapshot().active)")
        pg.evaluate("location.hash='#/sdof'")
        pg.locator('.sim-panel').scroll_into_view_if_needed()
        pg.wait_for_function("window.__simState?.()?.renderer === 'webgl'")
    counts = pg.evaluate("oldSdof.map(s => s.snapshot().frames)")
    pg.wait_for_timeout(250)
    assert pg.evaluate("oldSdof.map(s => s.snapshot().frames)") == counts
    b.close()
    assert not errors, errors

    # No-WebGL fallback: 2D animated canvas + 2D demo chart, zero errors.
    b = p.chromium.launch(args=['--disable-webgl', '--disable-3d-apis'])
    pg = b.new_page(viewport={'width': 390, 'height': 844}, reduced_motion='reduce')
    fb_errors = []
    pg.on('console', lambda m: m.type == 'error' and fb_errors.append(m.text))
    pg.on('pageerror', lambda e: fb_errors.append(str(e)))
    pg.goto(BASE + '#/sdof')
    pg.locator('.sim-panel').scroll_into_view_if_needed()
    pg.wait_for_function("window.__simState?.()?.renderer === '2d'")
    assert pg.locator('canvas.demo').is_visible()
    pg.locator('#sim-release').click()
    pg.wait_for_timeout(100)
    a = pg.locator('canvas.sim-fallback').screenshot()
    pg.wait_for_timeout(300)
    assert pg.locator('canvas.sim-fallback').screenshot() != a, '2D fallback did not animate'
    pg.screenshot(path='screenshots/sdof-no-webgl.png')
    assert not fb_errors, fb_errors
    b.close()
    print('PASS sdof (freeDecay, ζ = 0): WebGL pixels, Reduce Motion rest, Bounce it moves mass with still camera, exact cosine match, drag/clamp, km/sag/cant modes + demo redraw, invalid input pause/recovery, offscreen pause, 3 route disposals, no-WebGL 2D + demo')


if __name__ == '__main__':
    from playwright.sync_api import sync_playwright
    with sync_playwright() as p:
        run_sdof_checks(p)
