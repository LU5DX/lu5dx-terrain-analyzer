#!/usr/bin/env python3
"""Builds the publishable site: the app at the root and the manual under /docs/.

    python tools/assemble.py

Produces ``site/`` with::

    site/index.html  engine.js  pe-worker.js     <- the app, at the root (unchanged files)
    site/docs/ ...                                <- the MkDocs manual (en at /docs/, es at /docs/es/)

The GitHub Actions workflow calls this same script, so what is verified locally
is what gets published.
"""

import os
import shutil
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP_FILES = ("index.html", "engine.js", "pe-worker.js", "app.js", "geo.js", "i18n.js", "ga.js")
APP_DIRS = ("vendor",)  # vendored Leaflet, served from the same site


def run(cmd):
    print("+", " ".join(cmd))
    subprocess.run(cmd, cwd=ROOT, check=True)


def main():
    # 0. start from a clean site/ (mkdocs only manages site/docs, so stale files
    #    from an earlier build would otherwise linger at the root)
    site = os.path.join(ROOT, "site")
    if os.path.isdir(site):
        shutil.rmtree(site)
    # 1. the manual, built under site/docs/ (so the published URL keeps the app at / and the manual at /docs/)
    run([sys.executable, "-m", "mkdocs", "build", "-d", "site/docs"])
    # 2. the app, copied untouched to the site root
    for f in APP_FILES:
        shutil.copy2(os.path.join(ROOT, f), os.path.join(ROOT, "site", f))
        print("+ cp %s -> site/" % f)
    for d in APP_DIRS:
        shutil.copytree(os.path.join(ROOT, d), os.path.join(ROOT, "site", d))
        print("+ cp -r %s -> site/" % d)
    print("OK: app at site/ root, manual under site/docs/")


if __name__ == "__main__":
    main()
