"""The elevation pattern card with several antennas: the pattern has to stay in sight. The compass is at the top, beside
the bands, always in view; the antennas are one line each under a single row of headings; the part where they are set
and the table that compares them fold, and the page remembers it; with several antennas the tiles give way to the table;
the notes of the table are in its "?"."""
from playwright.sync_api import sync_playwright
from harness import open_app, set_site, set_antenna, add_antennas, Checks

top = lambda pg, sel: pg.evaluate("s => Math.round(document.querySelector(s).getBoundingClientRect().top - document.getElementById('pchart').closest('section.card').getBoundingClientRect().top)", sel)

with sync_playwright() as pw:
    T = Checks()
    br, pg, errors, srv = open_app(pw, expose=('S',), width=1660, height=1000)
    set_site(pg); set_antenna(pg, 'dip', '80', '23'); pg.wait_for_timeout(1500)
    T.ok('one antenna: the tiles, no table', pg.is_visible('#patTiles') and not pg.is_visible('#cmpWrap'))
    add_antennas(pg, ['35', '60']); pg.wait_for_timeout(2500)
    T.ok('three antennas: the table takes the place of the tiles', pg.is_visible('#cmpTable') and not pg.is_visible('#patTiles') and pg.locator('#cmpTable tbody tr').count() == 3)
    T.ok('the compass is at the top of the card, above the antennas and beside the bands', top(pg, '#mini') < top(pg, '#elType') and abs(top(pg, '#mini') - top(pg, '#elBands')) < 40 and pg.locator('#mini').bounding_box()['x'] > pg.locator('#elBands').bounding_box()['x'] + 400, [top(pg, '#mini'), top(pg, '#elBands'), top(pg, '#elType')])
    rows = pg.eval_on_selector_all('#antBody > .arow:not(.opts), #elMore > .arow', 'a => a.map(r => Math.round(r.getBoundingClientRect().height))')
    T.ok('one line per antenna under a single row of headings', len(rows) == 3 and rows[1] <= 44 and rows[2] <= 44 and pg.eval_on_selector_all('#elMore label > span', 'a => a.filter(s => s.offsetParent).length') == 0 and pg.eval_on_selector_all('#elMore .anum', 'a => a.map(s => s.textContent)') == ['2', '3'], rows)
    cols = pg.evaluate("[document.getElementById('elH').getBoundingClientRect().left, document.querySelector('#elMore input[type=number]').getBoundingClientRect().left]")
    T.ok('...in the same columns', abs(cols[0] - cols[1]) < 1, cols)
    pg.locator('#elMore select').first.select_option('ve'); pg.wait_for_timeout(1500)
    T.ok('a row says its own heading only where it differs (the base of a vertical)', pg.eval_on_selector_all('#elMore label > span', 'a => a.filter(s => s.offsetParent).map(s => s.textContent)') == ['Altura de la base (m)'])
    pg.locator('#elMore select').first.select_option('dip'); pg.wait_for_timeout(1500)
    full = top(pg, '#pchart')
    # the "?" of the table has what was written under it
    pg.click('#cmpHq'); pg.wait_for_timeout(300); box = pg.inner_text('#helpB'); pg.click('#helpX')
    T.ok('the notes of the table are in its "?", lit when one is a warning', '1,7 dB con dipolos' in box and 'warn' in pg.get_attribute('#cmpHq', 'class') and pg.locator('#cmpLow').is_hidden(), box)
    # folding
    T.ok('both parts start open', pg.get_attribute('#antFoldBtn', 'aria-expanded') == 'true' and pg.get_attribute('#cmpFoldBtn', 'aria-expanded') == 'true' and pg.is_hidden('#antSum'))
    pg.click('#antFoldBtn'); pg.wait_for_timeout(300)
    T.ok('the antennas folded: one line that says what there is', pg.is_hidden('#antBody') and pg.get_attribute('#antFoldBtn', 'aria-expanded') == 'false' and pg.eval_on_selector_all('#antSum span', 'a => a.map(s => s.textContent)') == ['1 · Dipolo horizontal · 23,0 m', '2 · Dipolo horizontal · 35,0 m', '3 · Dipolo horizontal · 60,0 m'], pg.inner_text('#antSum'))
    T.ok('the compass is still there, and still aims', pg.is_visible('#mini') and (pg.click('#azUp'), pg.wait_for_timeout(600), pg.input_value('#az'))[2] == '91', pg.input_value('#az'))
    pg.click('#cmpFoldBtn'); pg.wait_for_timeout(300)
    T.ok('the table folded: only its heading stays', pg.is_hidden('#cmpTable') and pg.is_visible('#cmpFoldBtn') and pg.is_visible('#cmpHq'))
    shut = top(pg, '#pchart')
    T.ok('with both folded the pattern is within the first screen', shut < full - 250 and shut < 400, [full, shut])
    pg.reload(); pg.wait_for_timeout(2500)
    T.ok('the page remembers both', pg.is_hidden('#antBody') and pg.is_hidden('#cmpTable') and pg.locator('#antSum span').count() == 3)
    pg.click('#antFoldBtn'); pg.wait_for_timeout(300); pg.locator('#elMore input[type=checkbox]').first.uncheck(); pg.wait_for_timeout(600); pg.click('#antFoldBtn'); pg.wait_for_timeout(300)
    T.ok('an antenna taken out of view is struck in that line', pg.eval_on_selector_all('#antSum span', 'a => a.map(s => s.className)') == ['', 'off', ''])
    pg.click('#antFoldBtn'); pg.click('#cmpFoldBtn'); pg.wait_for_timeout(300)
    T.ok('open again: rows and table back', pg.is_visible('#elType') and pg.is_visible('#cmpTable'))
    pg.locator('#elMore button').first.click(); pg.wait_for_timeout(600); pg.locator('#elMore button').first.click(); pg.wait_for_timeout(1500)
    T.ok('back to one antenna: the tiles again', pg.is_visible('#patTiles') and not pg.is_visible('#cmpWrap') and pg.locator('#elMore .arow').count() == 0)
    br.close(); srv.shutdown(); T.done(errors)
