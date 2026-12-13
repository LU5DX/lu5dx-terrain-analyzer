"""3D lobe: the store, the comparison between antennas and all the unrolled lobes at once."""
import time
from playwright.sync_api import sync_playwright
from harness import open_app, set_site, set_antenna, add_antennas, tab, wait_text, wait_empty, Checks

with sync_playwright() as pw:
    br, pg, errors, srv = open_app(pw); T = Checks()
    set_site(pg); set_antenna(pg, 'y3', '20', '10'); tab(pg, 'v3', 2500); pg.click('#v3LobeBtn')
    T.ok('lobe computed', wait_text(pg, '#v3LobeInfo', 'rojo'))
    T.ok('one antenna: no comparison row', pg.locator('#v3Cmp').is_hidden())
    pg.locator('#v3Lay input[value=stack]').check(force=True); pg.wait_for_timeout(300)

    tab(pg, 'terrain', 400); add_antennas(pg, ['20', '30']); tab(pg, 'v3', 1500); wait_text(pg, '#v3LobeInfo', 'rojo')
    ticks = pg.evaluate("[...document.querySelectorAll('#v3CmpList input')].map(x => [x.value, x.checked, x.disabled].join(':'))")
    T.ok('three antennas: one tick each, the one of the lobe ticked and fixed', ticks == ['0:true:true', '1:false:false', '2:false:false'], ticks)

    pg.locator('#v3CmpList input[value="1"]').check(); pg.wait_for_timeout(600)
    T.ok('ticking an antenna not computed yet starts its calculation', 'calculando 2' in pg.inner_text('#v3CmpInfo'), pg.inner_text('#v3CmpInfo'))
    T.ok('...and it ends', wait_empty(pg, '#v3CmpInfo'))
    cb = pg.locator('#v3Chart').bounding_box(); pg.mouse.move(cb['x'] + 300, cb['y'] + 60); pg.wait_for_timeout(200)
    T.ok('reading of the line chart carries the other antenna', ' · 2: ' in pg.inner_text('#v3ChartRead'), pg.inner_text('#v3ChartRead'))

    pg.click('#v3CmpAll'); pg.wait_for_timeout(700); wait_empty(pg, '#v3CmpInfo')
    T.ok('all charts at once: three maps', pg.locator('#v3Grid canvas').count() == 3)
    g = pg.locator('#v3Grid canvas').nth(2); g.scroll_into_view_if_needed(); gb = g.bounding_box(); pg.mouse.move(gb['x'] + 200, gb['y'] + 150); pg.wait_for_timeout(200)
    lines = pg.evaluate("[document.querySelectorAll('.chx:not([hidden])').length, document.querySelectorAll('.chy:not([hidden])').length]")
    reads = pg.evaluate("[...document.querySelectorAll('p.read')].map(x => x.textContent.trim())")
    T.ok('cross hair on every chart', lines == [4, 3], lines)
    T.ok('a reading under every chart, same bearing', len(reads) == 4 and all(r.startswith('Rumbo 95°') for r in reads), reads)
    pg.mouse.move(5, 5); pg.wait_for_timeout(200)
    T.ok('cross hair gone when the mouse leaves', pg.evaluate("document.querySelectorAll('.chx:not([hidden]), .chy:not([hidden])').length") == 0)
    g = pg.locator('#v3Grid canvas').nth(1); gb = g.bounding_box(); pg.mouse.click(gb['x'] + 50 + (gb['width'] - 116) * 0.25, gb['y'] + 100); pg.wait_for_timeout(1200)
    T.ok('click on a map aims the antenna', pg.input_value('#az') == '90', pg.input_value('#az'))

    # the store: an antenna computed before comes back at once, also after a reload
    t0 = time.time(); pg.select_option('#v3LobeAnt', '2'); ok = wait_text(pg, '#v3LobeInfo', 'rojo'); dt = time.time() - t0
    T.ok('lobe of an antenna already computed: from the store', ok and dt < 3, '%.1f s' % dt)
    pg.click('#v3CmpAll'); pg.wait_for_timeout(500); T.ok('all charts off', pg.locator('#v3Grid').is_hidden())
    pg.locator('#v3Lay input[value=side]').check(force=True); pg.wait_for_timeout(300); pg.click('#v3CmpAll'); pg.wait_for_timeout(500)
    T.ok('side by side + all charts: only data while it is on', pg.get_attribute('#v3Split', 'data-lay') == 'data')
    pg.click('#v3CmpAll'); pg.wait_for_timeout(400); T.ok('...and back', pg.get_attribute('#v3Split', 'data-lay') == 'side')
    stored = pg.evaluate("new Promise(r => { const q = indexedDB.open('ta-lobes'); q.onsuccess = () => { const g = q.result.transaction('lobes').objectStore('lobes').getAll(); g.onsuccess = () => r(g.result.map(x => x.d.az.length)); }; })")
    T.ok('three whole lobes in the database', sorted(stored) == [72, 72, 72], stored)
    br.close(); srv.shutdown(); T.done(errors)
