"""Verifies the assembled site works, including the full-wave calculation.

Serves site/ (the output of tools/assemble.py), opens the app, sets a horizontal
antenna (whose default method is the full wave, run in pe-worker.js) and checks
that the elevation pattern is actually computed.

    python tools/verify_site.py      # exit 0 = OK
"""

import functools
import http.server
import os
import sys
import threading
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tests", "ui"))

from playwright.sync_api import sync_playwright  # noqa: E402
import harness  # noqa: E402

SITE = os.path.join(ROOT, "site")


@functools.lru_cache(maxsize=4096)
def _elev(z, x, y):
    url = f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"
    return urllib.request.urlopen(url, timeout=30).read()


def _serve():
    h = functools.partial(harness._Quiet, directory=SITE)
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), h)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, "http://127.0.0.1:%d" % srv.server_address[1]


def main():
    if not os.path.isfile(os.path.join(SITE, "index.html")):
        raise SystemExit("site/ not built: run python tools/assemble.py first")

    with sync_playwright() as pw:
        srv, base = _serve()
        br = pw.chromium.launch()
        pg = br.new_page(viewport={"width": 1500, "height": 950}, color_scheme="light")
        pg.add_init_script(harness.PICKERS_OFF)
        errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)))

        def route(r):
            u = r.request.url
            if "elevation-tiles-prod" in u:
                z, x, y = (int(v) for v in u.split("?")[0].rsplit(".", 1)[0].split("/")[-3:])
                r.fulfill(body=_elev(z, x, y), content_type="image/png",
                          headers={"Access-Control-Allow-Origin": "*"})
            elif "leaflet.js" in u:
                r.fulfill(path=os.path.join(harness.LEAFLET, "leaflet.js"), content_type="text/javascript")
            elif "leaflet.css" in u:
                r.fulfill(path=os.path.join(harness.LEAFLET, "leaflet.css"), content_type="text/css")
            else:
                r.continue_()

        pg.route("**/*", route)
        pg.goto(base + "/index.html")
        pg.wait_for_timeout(2000)

        # coastal site + a horizontal antenna (full wave is its default method)
        for fid, val in (("#lat", "-33.0450"), ("#lon", "-71.6400"), ("#az", "270"), ("#dist", "20")):
            pg.fill(fid, val)
            pg.dispatch_event(fid, "change")
        pg.wait_for_timeout(4000)
        harness.set_antenna(pg, kind="y3", band="20", height="20")
        pg.wait_for_timeout(3500)

        npaths = pg.eval_on_selector_all("#pchart path", "els => els.length")
        vpk = pg.inner_text("#vPk")
        print("page errors:", errors or "none")
        print("SVG paths in the pattern chart:", npaths)
        print("peak gain (#vPk):", vpk)

        ok = npaths > 0 and vpk.strip() != "—" and not errors
        print("FULL-WAVE OK" if ok else "FULL-WAVE FALLO")
        br.close()
        srv.shutdown()
        raise SystemExit(0 if ok else 1)


if __name__ == "__main__":
    main()
