"""Maintenance: update the manual when the app changes.

Reads the diff of the watched app files (index.html and the ES modules), updates the affected
English pages with an LLM, then re-translates the changed pages with the hash
cache. It does not commit: the caller (the workflow) commits and opens the PR.

Usage:
    python tools/maintain.py --base <commit>   # diff <commit>..HEAD
    python tools/maintain.py                   # diff HEAD~1..HEAD (or the working tree)

Environment: LLM_PROVIDER + *_API_KEY (see tools/llm.py). Run tools/build_map.py
first so tools/state/texts.json reflects the new index.html.

Two passes keep the model within its output budget: first it names the pages the
diff touches (a short list), then it rewrites each page in its own call. Only the
English half of the text map is sent, and a page path must resolve to a real file
under manual/ before it is ever written.
"""
import argparse
import json
import subprocess
import sys
from pathlib import Path

import llm
import translation_cache as tc
from translate import translate, update_translation

REPO = Path(__file__).parent.parent
MANUAL = REPO / "manual"
WATCH = ["index.html", "engine.js", "pe-worker.js", "app.js", "geo.js", "i18n.js"]

VOICE = (
    "Voice: a radio amateur explaining to another. Short sentences, second person. No "
    "\"delve\", no \"in this section we will\", no impersonal passive, no lists over ~7 "
    "bullets. Units always explicit (m, km, MHz, dBi, dB, °). Never invent a number or a UI "
    "label: take them from the diff and the text map. Keep the state as it is now, not history."
)

# The app is ES modules, not one monolith: keep the split straight so pages that describe
# the files (science/architecture) do not fold geo.js and i18n.js into app.js.
FILES = (
    "The app is these files: index.html (markup and styles), app.js (interface, state, worker "
    "pools), geo.js (geodesy, Maidenhead, sea, figure-of-merit), i18n.js (the UI texts, T.es/"
    "T.en), engine.js (the terrain engine, TA_ENGINE), pe-worker.js (the parallel worker). "
)

SYSTEM_IDENTIFY = (
    "You maintain the English manual of the LU5DX Terrain Analyzer, a single-page web tool "
    "that shows how real terrain affects HF antennas. " + FILES + "The app changed; look at the diff and "
    "name the manual pages (English, *.en.md, paths relative to manual/) whose content the "
    "change affects. Return a JSON array of paths, for example [\"guide/limits.en.md\"]. If "
    "no page is affected, return []. Return ONLY the JSON array, no commentary."
)

SYSTEM_UPDATE = (
    "You maintain the English manual of the LU5DX Terrain Analyzer, a single-page web tool "
    "that shows how real terrain affects HF antennas. " + FILES + "The app changed; update this ONE page "
    "so it matches the change. " + VOICE + " "
    "Preserve markdown, MathJax (\\( \\) and \\[ \\]), backtick code, and figure paths. "
    "Return ONLY the complete new markdown of the page, no commentary, no code fence."
)


def get_diff(base: str | None) -> str:
    args = ["git", "diff"]
    if base:
        args += [base, "HEAD"]
    else:
        args += ["HEAD~1", "HEAD"]
    args += ["--", *WATCH]
    r = subprocess.run(args, cwd=REPO, capture_output=True, text=True)
    if r.returncode != 0:
        sys.exit(f"[maintain] git diff failed: {r.stderr.strip()}")
    return r.stdout


def read_pages() -> dict[str, str]:
    out = {}
    for p in sorted(MANUAL.rglob("*.en.md")):
        out[p.relative_to(MANUAL).as_posix()] = p.read_text(encoding="utf-8")
    return out


def parse_json_array(text: str) -> list:
    text = text.strip()
    if text.startswith("```"):
        text = text.split("\n", 1)[1] if "\n" in text else ""
        text = text.rsplit("```", 1)[0]
    a, b = text.find("["), text.rfind("]")
    if a == -1 or b <= a:
        raise ValueError("no JSON array in the model response")
    return json.loads(text[a:b + 1])


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", default=None, help="commit to diff against (default: HEAD~1)")
    ap.add_argument("--dry-run", action="store_true", help="print the prompt sizes, do not call the model")
    args = ap.parse_args()

    diff = get_diff(args.base)
    if not diff.strip():
        print("[maintain] no change in the watched files; nothing to do")
        return

    state = json.loads((REPO / "tools" / "state" / "texts.json").read_text(encoding="utf-8"))
    texts_en = json.dumps(state.get("en", {}), ensure_ascii=False, indent=1)  # only the English half
    pages = read_pages()

    if args.dry_run:
        print(f"[maintain] diff {len(diff)} chars, {len(pages)} EN pages, EN text map {len(texts_en)} chars; --dry-run: not calling the model")
        return

    # pass 1: which pages does the diff touch? (a short list, cheap to generate)
    identify_user = "The diff of the app:\n```\n" + diff + "\n```\n\nThe English manual pages:\n" + "\n".join(pages.keys())
    reply = llm.chat(SYSTEM_IDENTIFY, identify_user, max_tokens=1024)
    affected = parse_json_array(reply)
    if not isinstance(affected, list):
        print("[maintain] the model returned no list of pages")
        return
    # a page path must be a real file under manual/ — this also rejects traversal and absolute paths
    affected = [p for p in affected if isinstance(p, str) and p in pages]
    if not affected:
        print("[maintain] the model reported no page changes")
        return
    print(f"[maintain] affected pages: {', '.join(affected)}")

    tc.load()
    for path in affected:
        old_en = pages[path]
        page_user = ("The diff of the app:\n```\n" + diff + "\n```\n"
                     "The English UI strings (key = label), for reference:\n```\n" + texts_en + "\n```\n"
                     f"Current page {path}:\n" + old_en)
        content = llm.chat(SYSTEM_UPDATE, page_user, max_tokens=8192)
        en = MANUAL / path
        es_file = en.with_name(en.name.replace(".en.md", ".es.md"))
        old_es = es_file.read_text(encoding="utf-8") if es_file.exists() else ""
        en.write_text(content, encoding="utf-8")
        if old_en and old_es:
            es = update_translation(old_en, content, old_es)
        else:
            es = translate(content)
        es_file.write_text(es, encoding="utf-8")
        tc.record_translation(en, path)
        print(f"[maintain] updated {path}")
    tc.save()


if __name__ == "__main__":
    main()
