"""User-visible probe response, replay in a stationary camera, fallback and disposal."""
def run_srs_checks(p):
    for fallback in (False, True):
        browser = p.chromium.launch(args=['--disable-webgl', '--disable-3d-apis'] if fallback else [])
        try:
            page = browser.new_page(viewport={'width': 390, 'height': 844}, reduced_motion='reduce')
            errors = []
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.on('console', lambda m: m.type == 'error' and errors.append(m.text))
            for _ in range(2):
                page.goto('http://localhost:8765/#/srs')
                panel = page.locator('.sim-panel')
                panel.scroll_into_view_if_needed()
                renderer = '2d' if fallback else 'webgl'
                page.wait_for_function("r => window.__simState?.().renderer === r", arg=renderer)
                assert page.locator('.out output').all_inner_texts() == ['76.31', '76.31', '65.22']
                assert page.evaluate("window.__simState().massY === 0")
                if not fallback:
                    assert page.evaluate("window.__simState().pixelRange >= 12")
                page.locator('#sim-release').click()
                page.wait_for_function("Math.abs(window.__simState().massY) > .05")
                assert page.evaluate("Math.abs(window.__simState().baseY) < 1e-8")
                if not fallback:
                    panel.screenshot(path='screenshots/srs-sim.png')
                field = page.get_by_role('textbox', name='Probe frequency', exact=True)
                field.fill('100')
                assert page.locator('.out output').first.inner_text() != '76.31'
                field.fill('0')
                assert page.locator('#sim-release').is_disabled()
                assert page.locator('canvas.demo').is_hidden()
                page.goto('http://localhost:8765/#/units')
                page.wait_for_function("!window.__simState")
            assert not errors, errors
        finally:
            browser.close()
