"""A project and its file. Where the browser can write to a file of the disk: the "New" box (name, place, Save with the file
dialog), every change written to the file, the line that says where things stand, a file that needs reconnecting, a file
changed from somewhere else, and "Open file" that never doubles a project or replaces it without asking. Where it cannot:
the project lives in the browser, is exported by hand and the line says whether there are changes not exported."""
import json
from playwright.sync_api import sync_playwright
from harness import open_app, set_site, set_antenna, new_project, tab, Checks

state = lambda pg: pg.get_attribute('#pFileState', 'data-state')
line = lambda pg: pg.inner_text('#pFileState')
count = lambda pg: pg.locator('#proj option').count()
read = lambda pg, n: json.loads(pg.evaluate("n => window.__read(n)", n))['projects'][0]
cur = lambda pg: pg.evaluate("[document.getElementById('proj').value, document.getElementById('projName').value, S.lat, S.lon, S.az, S.ant.type, S.ant.h, S.more.length, S.dests.length]")
keys = lambda pg: pg.evaluate("new Promise(ok => { const q = indexedDB.open('ta-files', 1); q.onupgradeneeded = () => q.result.createObjectStore('h'); q.onsuccess = () => { const r = q.result.transaction('h').objectStore('h').getAllKeys(); r.onsuccess = () => ok(r.result); }; })")


def height(pg, h):
    pg.fill('#elH', h); pg.dispatch_event('#elH', 'change'); pg.wait_for_timeout(1300)


with sync_playwright() as pw:
    T = Checks()
    # ---------- a browser that can write to a file
    br, pg, errors, srv = open_app(pw, expose=('S',), files=True)
    set_site(pg); set_antenna(pg, 'y3', '20', '20'); n0 = count(pg)
    T.ok('no file yet: the line says so, and the buttons are "Save as" and "Open file"', state(pg) == 'none' and 'Sin archivo' in line(pg) and pg.inner_text('#pExp') == 'Guardar como…' and pg.inner_text('#pImp') == 'Abrir archivo…', [state(pg), line(pg)])

    # the "New" box
    pg.click('#pNew'); pg.wait_for_timeout(300)
    T.ok('"New" opens a box; nothing can be saved yet', pg.locator('#newDlg[open]').count() == 1 and pg.is_disabled('#nwSave') and pg.is_disabled('#nwSkip') and count(pg) == n0)
    pg.fill('#nwName', 'Mi estación'); pg.fill('#nwPlace', 'zzz'); pg.wait_for_timeout(200)
    T.ok('a place that is not a locator or coordinates: said, still off', pg.is_disabled('#nwSave') and 'bad' in pg.get_attribute('#nwPlace', 'class'))
    pg.fill('#nwPlace', 'FF34qk'); pg.wait_for_timeout(200)
    T.ok('name and locator: the place is shown and Save lights up', pg.is_enabled('#nwSave') and 'FF34qk' in pg.inner_text('#nwHere') and 'on' in pg.get_attribute('#nwSave', 'class').split(), pg.inner_text('#nwHere'))
    pg.evaluate("window.__pickCancel = true"); pg.click('#nwSave'); pg.wait_for_timeout(500)
    T.ok('the file dialog cancelled: nothing is created, the box stays', pg.locator('#newDlg[open]').count() == 1 and count(pg) == n0 and pg.evaluate("window.__suggested") == ['mi-estacion-FF34qk.json'], pg.evaluate("window.__suggested"))
    pg.evaluate("window.__pickCancel = false"); pg.click('#nwSave'); pg.wait_for_timeout(1500); c = cur(pg); pid = c[0]
    T.ok('saved: the project exists, empty, at that place, in the Terrain tab', pg.locator('#newDlg[open]').count() == 0 and count(pg) == n0 + 1 and c[1] == 'Mi estación' and abs(c[2] + 35.5625) < 0.03 and abs(c[3] + 72.625) < 0.05 and c[5:] == ['dip', 15, 0, 0] and pg.locator('#tabTerrain').is_visible(), c)
    f = read(pg, 'mi-estacion-FF34qk.json')
    T.ok('its file is written, with the identity of the project', f['id'] == pid and f['name'] == 'Mi estación' and f['site']['ant']['type'] == 'dip' and abs(f['site']['lat'] - c[2]) < 1e-9, [f['id'], f['name']])
    T.ok('the line says the file is up to date, by name', state(pg) == 'ok' and 'Archivo al día: mi-estacion-FF34qk.json' in line(pg), line(pg))

    # every change goes to the file
    height(pg, '27'); f = read(pg, 'mi-estacion-FF34qk.json')
    T.ok('a change is written to the file by itself', f['site']['ant']['h'] == 27 and state(pg) == 'ok', [f['site']['ant']['h'], state(pg)])
    pg.fill('#projName', 'Mi estación dos'); pg.wait_for_timeout(1200)
    T.ok('so is a new name', read(pg, 'mi-estacion-FF34qk.json')['name'] == 'Mi estación dos' and state(pg) == 'ok')
    pg.reload(); pg.wait_for_timeout(2500)
    T.ok('after a reload the project is still tied to its file', state(pg) == 'ok' and 'mi-estacion-FF34qk.json' in line(pg) and cur(pg)[0] == pid, line(pg))
    height(pg, '31'); T.ok('and changes keep going to it', read(pg, 'mi-estacion-FF34qk.json')['site']['ant']['h'] == 31)

    # a new visit in which the browser asks again before writing
    pg.evaluate("localStorage.setItem('__perm', 'prompt')"); pg.reload(); pg.wait_for_timeout(2500)
    T.ok('the file needs reconnecting: the line warns and offers it', state(pg) == 'ask' and 'desconectado' in line(pg) and pg.locator('#pFileRe').is_visible() and 'warn' in pg.get_attribute('#pFileState', 'class'), line(pg))
    height(pg, '33')
    T.ok('meanwhile changes stay in the browser, not in the file', read(pg, 'mi-estacion-FF34qk.json')['site']['ant']['h'] == 31 and state(pg) == 'ask')
    pg.click('#pFileRe'); pg.wait_for_timeout(1200)
    T.ok('"Reconnect": the file takes what the browser has', state(pg) == 'ok' and read(pg, 'mi-estacion-FF34qk.json')['site']['ant']['h'] == 33, [state(pg), line(pg)])

    # the file changed from somewhere else (another browser) while this one was away
    f = read(pg, 'mi-estacion-FF34qk.json'); f['site']['az'] = 123; f['updated'] = f['updated'] + 3600000
    pg.evaluate("([n, txt]) => window.__write(n, txt)", ['mi-estacion-FF34qk.json', json.dumps({'app': 'lu5dx-terrain-analyzer', 'format': 1, 'projects': [f]})])
    pg.evaluate("localStorage.setItem('__perm', 'prompt')"); pg.reload(); pg.wait_for_timeout(2500); pg.click('#pFileRe'); pg.wait_for_timeout(800)
    txt = pg.inner_text('#askDlg'); btns = pg.eval_on_selector_all('#askF button', 'a => a.map(b => b.dataset.k)')
    T.ok('the file is newer than the browser: asked which one stays', pg.locator('#askDlg[open]').count() == 1 and 'más nuevo' in txt and btns == ['file', 'here'], txt)
    pg.click('#askF button[data-k=file]'); pg.wait_for_timeout(1200)
    T.ok('"use the one in the file": the browser takes it', cur(pg)[4] == 123 and state(pg) == 'ok' and count(pg) == n0 + 1, [cur(pg), state(pg)])

    # "Open file": the same project with other content is never doubled or replaced without asking
    old = dict(f); old['site'] = dict(f['site']); old['site']['az'] = 45; old['updated'] = f['updated'] - 7200000
    pg.evaluate("([n, txt]) => window.__write(n, txt)", ['copia-vieja.json', json.dumps({'app': 'lu5dx-terrain-analyzer', 'format': 1, 'projects': [old]})])
    pg.evaluate("window.__openName = 'copia-vieja.json'"); pg.click('#pImp'); pg.wait_for_timeout(800)
    txt = pg.inner_text('#askDlg'); btns = pg.eval_on_selector_all('#askF button', 'a => a.map(b => b.dataset.k)')
    T.ok('opening an older copy of a project that is here: asked, and told which is newer', pg.locator('#askDlg[open]').count() == 1 and 'El de este navegador es más nuevo' in txt and btns == ['file', 'both', 'no'] and count(pg) == n0 + 1, txt)
    pg.click('#askF button[data-k=no]'); pg.wait_for_timeout(600)
    T.ok('cancel: nothing changes', count(pg) == n0 + 1 and cur(pg)[4] == 123 and 'mi-estacion-FF34qk.json' in line(pg))
    pg.click('#pImp'); pg.wait_for_timeout(600); pg.click('#askF button[data-k=both]'); pg.wait_for_timeout(1200); c2 = cur(pg)
    T.ok('"keep both": a second project, tied to the file that was opened', count(pg) == n0 + 2 and c2[0] != pid and c2[4] == 45 and 'copia-vieja.json' in line(pg) and state(pg) == 'ok', [c2, line(pg)])
    pg.evaluate("window.__openName = 'mi-estacion-FF34qk.json'"); pg.click('#pImp'); pg.wait_for_timeout(1200)
    T.ok('opening the file of a project that is here and equal: no question, no second copy, that project in view', pg.locator('#askDlg[open]').count() == 0 and count(pg) == n0 + 2 and cur(pg)[0] == pid, cur(pg))

    # without a file, then "Save as"; and deleting forgets the tie
    new_project(pg, 'Suelto', '-34.6, -58.4', button='#nwSkip'); c3 = cur(pg)
    T.ok('"go on without a file": created, kept in the browser only', count(pg) == n0 + 3 and c3[1] == 'Suelto' and state(pg) == 'none', [c3, state(pg)])
    pg.evaluate("window.__pickName = 'suelto.json'"); pg.click('#pExp'); pg.wait_for_timeout(1200)
    T.ok('"Save as" ties it to a file and writes it', state(pg) == 'ok' and 'suelto.json' in line(pg) and read(pg, 'suelto.json')['id'] == c3[0] and c3[0] in keys(pg), line(pg))
    pg.click('#pDel'); pg.wait_for_timeout(200); pg.click('#pDel'); pg.wait_for_timeout(800)
    T.ok('deleting the project forgets the tie; the file stays', c3[0] not in keys(pg) and count(pg) == n0 + 2 and read(pg, 'suelto.json')['name'] == 'Suelto', keys(pg))
    first = list(errors); br.close(); srv.shutdown()

    # ---------- a browser that cannot
    br, pg, errors, srv = open_app(pw, expose=('S',))
    set_site(pg); set_antenna(pg, 'y3', '20', '20'); n0 = count(pg)
    T.ok('no file dialogs: "Export" and "Import", and the line says the project is in the browser', pg.inner_text('#pExp') == 'Exportar' and pg.inner_text('#pImp') == 'Importar' and state(pg) == 'never' and 'Sin exportar' in line(pg), line(pg))
    pg.click('#pNew'); pg.wait_for_timeout(300)
    T.ok('the "New" box creates without a file and says why', pg.inner_text('#nwSave') == 'Crear' and pg.locator('#nwSkip').is_hidden() and 'no puede escribir' in pg.inner_text('#nwNote'), pg.inner_text('#nwNote'))
    pg.fill('#nwName', 'Sin disco'); pg.fill('#nwPlace', '-37.32, -59.09'); pg.press('#nwPlace', 'Enter'); pg.wait_for_timeout(1200)
    T.ok('Enter creates it', count(pg) == n0 + 1 and cur(pg)[1] == 'Sin disco' and state(pg) == 'never', cur(pg))
    with pg.expect_download() as d: pg.click('#pExp')
    path = d.value.path(); body = json.load(open(path, encoding='utf8')); pg.wait_for_timeout(400)
    T.ok('exported: the file is named by project and locator, carries the identity, and the line says so', d.value.suggested_filename.startswith('sin-disco-') and d.value.suggested_filename.endswith('.json') and body['projects'][0]['id'] == cur(pg)[0] and state(pg) == 'exported' and 'Exportado' in line(pg), [d.value.suggested_filename, line(pg)])
    height(pg, '24')
    T.ok('a change after that: the line warns there are changes not exported', state(pg) == 'changed' and 'Cambios sin exportar' in line(pg) and 'warn' in pg.get_attribute('#pFileState', 'class'), line(pg))
    pg.set_input_files('#pFile', path); pg.wait_for_timeout(800)
    T.ok('importing the file exported before the change: asked, not doubled', pg.locator('#askDlg[open]').count() == 1 and count(pg) == n0 + 1 and 'El de este navegador es más nuevo' in pg.inner_text('#askDlg'), pg.inner_text('#askDlg'))
    pg.click('#askF button[data-k=file]'); pg.wait_for_timeout(1200)
    T.ok('"use the one in the file": the project goes back to what the file has, still one project', count(pg) == n0 + 1 and cur(pg)[6] == 15, cur(pg))
    pg.set_input_files('#pFile', path); pg.wait_for_timeout(1000)
    T.ok('importing it again, now equal: no question and no second copy', pg.locator('#askDlg[open]').count() == 0 and count(pg) == n0 + 1)
    br.close(); srv.shutdown(); T.done(first + errors)
