"""A card in a window of its own (for a second monitor): the elevation pattern, and the chart and table of the 3D lobe.
The card itself is moved to the new window and this page keeps drawing it, so nothing is calculated twice: it leaves its
place in the page, follows what is done in either window, and comes back with the button of that window or when the
window is closed."""
from playwright.sync_api import sync_playwright
from harness import open_app, set_site, set_antenna, new_project, tab, real_errors, Checks

lay = lambda pg: pg.evaluate("document.getElementById('v3Split').dataset.lay")


def out(pg, key, errs):
    with pg.expect_popup() as pi: pg.click('button[data-out=%s]' % key)
    pop = pi.value; pop.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None); pop.on('pageerror', lambda e: errs.append('PAGEERR ' + str(e))); pop.wait_for_timeout(900)
    return pop


with sync_playwright() as pw:
    T = Checks(); perr = []
    br, pg, errors, srv = open_app(pw, expose=('S', 'LOBE'))
    set_site(pg); set_antenna(pg, 'y3', '20', '20')

    # ---------- the elevation pattern
    b = pg.locator('button[data-out=pat]')
    T.ok('the card of the elevation pattern has a button to open it in another window', b.count() == 1 and b.get_attribute('title') == 'Abrir en otra ventana')
    place = lambda: pg.evaluate("(() => { const c = document.getElementById('pchart').closest('section.card'); return [c.parentNode.id || c.parentNode.className, [...c.parentNode.children].indexOf(c)]; })()")
    before = place()
    pop = out(pg, 'pat', perr)
    T.ok('the card is in the new window and no longer in the page', pop.locator('#pchart').count() == 1 and pg.locator('#pchart').count() == 0 and pg.locator('#elBands').count() == 0)
    T.ok('the window is named after the card and the project, and has only the card and the way back', pop.title() == 'Diagrama de elevación · Proyecto 1' and pop.evaluate("[...document.body.children].map(e => e.className)") == ['outbar', 'card'] and pop.inner_text('#outBack') == 'Devolver a la ventana principal', pop.title())
    T.ok('no button to open it again from there', pop.locator('button[data-out=pat]').is_hidden())
    d0 = pop.inner_html('#pchart'); pk = pop.inner_text('#vPk')
    pop.fill('#elH', '30'); pop.dispatch_event('#elH', 'change'); pop.wait_for_timeout(1500)
    T.ok('a height typed in that window is the height of the project, and the pattern follows', pg.evaluate('S.ant.h') == 30 and pop.inner_html('#pchart') != d0 and pop.inner_text('#vPk') != pk, pop.inner_text('#vPk'))
    tab(pg, 'v3'); d1 = pop.inner_html('#pchart')
    pg.click('#v3Bands label:has-text("10")'); pg.wait_for_timeout(2000)
    T.ok('with the 3D tab in the page, a band chosen there reaches the pattern in the other window', pop.inner_html('#pchart') != d1 and pop.eval_on_selector_all('#elBands input', 'a => a.filter(r => r.checked).map(r => r.value)') == ['10'])
    pop.click('[data-help=curv]'); pop.wait_for_timeout(400)
    T.ok('a "?" of the card opens its box in that window', pop.locator('#helpDlg[open]').count() == 1 and pg.locator('#helpDlg').count() == 0)
    pop.click('#helpX'); pop.wait_for_timeout(300)
    T.ok('and the box goes back to the page', pop.locator('#helpDlg').count() == 0 and pg.locator('#helpDlg').count() == 1)
    pg.locator('input[name=lang][value=en]').check(force=True); pg.wait_for_timeout(1200)
    T.ok('the language of the page is the language of that window', pop.title() == 'Elevation pattern · Proyecto 1' and pop.inner_text('#outBack') == 'Back to the main window' and 'ELEVATION PATTERN' in pop.inner_text('h2').upper(), pop.title())
    pg.locator('input[name=lang][value=es]').check(force=True); pg.wait_for_timeout(1200)
    new_project(pg, 'Otro', 'FF34qk'); pg.wait_for_timeout(800)
    T.ok('a new project: the window shows it (name, its dipole)', pop.title() == 'Diagrama de elevación · Otro' and pop.input_value('#elType') == 'dip', pop.title())
    pop.set_viewport_size({'width': 820, 'height': 640}); pop.wait_for_timeout(300)
    pop.click('#outBack'); pg.wait_for_timeout(900)
    T.ok('"back": the window closes and the card is in its place again', pop.is_closed() and place() == before, [before, place()])
    d2 = pg.inner_html('#pchart'); pg.fill('#elH', '22'); pg.dispatch_event('#elH', 'change'); pg.wait_for_timeout(1500)
    T.ok('and works there as before', pg.inner_html('#pchart') != d2 and pg.locator('button[data-out=pat]').is_visible())
    pop = out(pg, 'pat', perr)
    T.ok('opened again: the size it had is kept', pop.evaluate('[innerWidth, innerHeight]') == [820, 640], pop.evaluate('[innerWidth, innerHeight]'))
    pop.close(); pg.wait_for_timeout(1500)
    T.ok('the window closed by hand: the card is back in the page', pg.locator('#pchart').count() == 1)
    pop = out(pg, 'pat', perr); pg.evaluate("window.dispatchEvent(new Event('beforeprint'))"); pg.wait_for_timeout(600); had = pg.locator('#pchart').count(); pg.evaluate("window.dispatchEvent(new Event('afterprint'))"); pg.wait_for_timeout(600)
    T.ok('printing the page brings the card back first, so the PDF has it', had == 1 and pop.is_closed())
    pop = out(pg, 'pat', perr); pg.reload(); pg.wait_for_timeout(2500)
    T.ok('the page reloaded: its windows close, and the card is in the page', pop.is_closed() and pg.locator('#pchart').count() == 1)

    # ---------- the chart and the table of the 3D lobe
    set_antenna(pg, 'y3', '20', '20'); tab(pg, 'v3'); pg.click('#v3LobeBtn')
    for _ in range(900):
        pg.wait_for_timeout(100)
        if 'rojo' in pg.inner_text('#v3LobeInfo'): break
    T.ok('the lobe is calculated, chart and table beside the 3D view', lay(pg) == 'side' and pg.locator('#v3TabBody tbody tr').count() == 72, lay(pg))
    w0 = pg.locator('#v3C').bounding_box()['width']
    pop = out(pg, 'lobe', perr); pop.wait_for_timeout(600)
    size = lambda: pop.evaluate("(() => { const c = document.getElementById('v3Chart'); return [c.clientWidth, c.width > 0 && c.height > 0]; })()")
    T.ok('chart and table in the new window; the 3D view takes the whole card', pop.locator('#v3TabBody tbody tr').count() == 72 and pg.locator('#v3Tab').count() == 0 and lay(pg) == 'stack' and pg.locator('#v3Lay').is_hidden() and pg.locator('#v3C').bounding_box()['width'] > w0 * 1.4, [lay(pg), w0, pg.locator('#v3C').bounding_box()['width']])
    T.ok('the chart is drawn at the width of that window', size()[1] and size()[0] > 800, size())
    pop.set_viewport_size({'width': 1300, 'height': 800}); pop.wait_for_timeout(600)
    T.ok('and again when the window changes size', size()[0] > 1200, size())
    bb = pop.locator('#v3Chart').bounding_box(); pop.mouse.move(bb['x'] + bb['width'] * .5, bb['y'] + bb['height'] * .6); pop.wait_for_timeout(300)
    T.ok('the reading under the pointer works there', 'Rumbo' in pop.inner_text('#v3ChartRead'), pop.inner_text('#v3ChartRead'))
    pop.locator('#v3TabBody tbody tr').nth(60).click(); pg.wait_for_timeout(1500)
    T.ok('a click on a row of the table aims the antenna of the page', pg.input_value('#az') == '300' and pop.locator('#v3TabBody tr.now').count() == 1, pg.input_value('#az'))
    pop.click('#outBack'); pg.wait_for_timeout(900)
    T.ok('"back": chart and table beside the 3D view again', pop.is_closed() and pg.locator('#v3Tab').is_visible() and lay(pg) == 'side' and pg.locator('#v3Lay').is_visible(), lay(pg))
    T.ok('nothing went wrong in the other windows', not real_errors(perr), real_errors(perr))
    br.close(); srv.shutdown(); T.done(errors)
