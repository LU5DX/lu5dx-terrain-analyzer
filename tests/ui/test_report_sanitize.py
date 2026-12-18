"""The report sanitizer (repClean -> vendored DOMPurify) keeps the report's own
HTML and SVG chart and strips anything that could load, run or link out.

repClean is exposed on window by the harness so this test exercises the real
function, not a copy of its configuration.
"""
from playwright.sync_api import sync_playwright
import harness

CHART = '<svg viewBox="0 0 700 300" width="100%" role="img" aria-label="patron"><path d="M62 14 L400 200" fill="none" stroke="#c33" stroke-width="2" stroke-linecap="round"/><text x="10" y="20" font-size="11" fill="#444">-3 dB</text></svg>'

# (name, html, keep=[...], strip=[...])
CASES = [
    ('SVG chart preserved', CHART, ['<path d="M62 14 L400 200"', '<text x="10" y="20"', 'stroke-linecap="round"'], []),
    ('View-in-Terrain button kept', '<button class="btn" data-v="0">View in Terrain</button>', ['<button', 'data-v="0"', 'View in Terrain'], []),
    ('safe div + class + data-* kept', '<div class="note" data-x="1" title="t">hello</div>', ['<div class="note" data-x="1" title="t">hello</div>'], []),
    ('script stripped', '<script>alert(1)</script>', [], ['<script', 'alert(1)']),
    ('img onerror -> img forbidden', '<img src=x onerror="alert(1)">', [], ['<img', 'onerror']),
    ('iframe stripped', '<iframe src="https://evil.example"></iframe>', [], ['<iframe']),
    ('a javascript: stripped', '<a href="javascript:alert(1)">x</a>', [], ['<a', 'javascript:']),
    ('a https link forbidden', '<a href="https://evil.example">x</a>', [], ['<a', 'evil.example']),
    ('form stripped', '<form action="https://evil.example"><input name="x"></form>', [], ['<form', '<input']),
    ('svg a xlink stripped', '<svg><a xlink:href="javascript:alert(1)"><text>y</text></a></svg>', ['<text>y</text>'], ['javascript:', 'xlink:href']),
    ('math stripped', '<math><mtext>hi</mtext></math>', [], ['<math']),
    ('style expression stripped', '<div style="color:expression(alert(1))">x</div>', ['<div'], ['expression']),
    ('style url() stripped', '<div style="background:url(https://evil.example/x.png)">x</div>', ['<div'], ['url(']),
    ('style @import stripped', '<div style="background:@import url(x)">x</div>', ['<div'], ['@import']),
    ('style safe color kept', '<div style="color:red">x</div>', ['<div style="color:red"'], []),
    ('style var() kept', '<div style="border-color: var(--warn)">x</div>', ['var(--warn)'], []),
]


def main():
    with sync_playwright() as pw:
        br, pg, errors, srv = harness.open_app(pw, expose=('repClean',))
        failed = 0
        for name, html, keep, strip in CASES:
            out = pg.evaluate("repClean('%s')" % html.replace("'", "\\'"))
            ok = all(k in out for k in keep) and all(s not in out for s in strip)
            if not ok:
                failed += 1
            print(('ok   ' if ok else 'FAIL ') + name + ' | ' + out)
        errs = harness.real_errors(errors)
        print('no console errors' if not errs else 'CONSOLE ERRORS: %s' % errs)
        if errs:
            failed += 1
        print('all passed' if not failed else '%d failed' % failed)
        br.close(); srv.shutdown()
        raise SystemExit(1 if failed else 0)


if __name__ == '__main__':
    main()
