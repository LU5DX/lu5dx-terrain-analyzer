"""Maintenance: update the manual when the app changes.

Reads the diff of index.html / engine.js / pe-worker.js, updates the affected
English pages with an LLM, then re-translates the changed pages with the hash
cache. It does not commit: the caller (the workflow) commits and opens the PR.

Usage:
    python tools/maintain.py --base <commit>   # diff <commit>..HEAD
    python tools/maintain.py                   # diff HEAD~1..HEAD (or the working tree)

Environment: LLM_PROVIDER + *_API_KEY (see tools/llm.py). Run tools/build_map.py
first so tools/state/texts.json reflects the new index.html.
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
WATCH = ["index.html", "engine.js", "pe-worker.js"]

SYSTEM = (
    "You maintain the English manual of the LU5DX Terrain Analyzer, a single-page web "
    "tool that shows how real terrain affects HF antennas. The app changed; your job is "
    "to update ONLY the manual pages whose content the change affects.\n"
    "Voice: a radio amateur explaining to another. Short sentences, second person. No "
    "\"delve\", no \"in this section we will\", no impersonal passive, no lists over ~7 "
    "bullets.\n"
    "Units always explicit (m, km, MHz, dBi, dB, °). Never invent a number or a UI label: "
    "take them from the diff and the text map. Keep the state as it is now, not history.\n"
    "Preserve markdown, MathJax (\\( \\) and \\[ \\]), backtick code, and figure paths.\n"
    "If the diff does not affect any page's content, return an empty object.\n"
    "Return a single JSON object: keys are page paths relative to manual/ (e.g. "
    "\"guide/limits.en.md\"), values are the complete new markdown. Return ONLY the JSON, "
    "no commentary, no code fence."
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


def build_user(diff: str, texts: str, pages: dict[str, str]) -> str:
    parts = ["The diff of the app:\n```\n" + diff + "\n```\n"]
    parts.append("The English UI strings (key = label), for reference:\n```\n" + texts + "\n```\n")
    parts.append("The current English manual pages:\n")
    for path, content in pages.items():
        parts.append(f"--- {path} ---\n{content}\n")
    return "\n".join(parts)


def parse_json(text: str) -> dict:
    text = text.strip()
    if text.startswith("```"):
        text = text.split("\n", 1)[1] if "\n" in text else ""
        text = text.rsplit("```", 1)[0]
    a, b = text.find("{"), text.rfind("}")
    if a == -1 or b <= a:
        raise ValueError("no JSON object in the model response")
    return json.loads(text[a:b + 1])


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", default=None, help="commit to diff against (default: HEAD~1)")
    ap.add_argument("--dry-run", action="store_true", help="print the prompt, do not call the model")
    args = ap.parse_args()

    diff = get_diff(args.base)
    if not diff.strip():
        print("[maintain] no change in the watched files; nothing to do")
        return

    texts = (REPO / "tools" / "state" / "texts.json").read_text(encoding="utf-8")
    pages = read_pages()
    user = build_user(diff, texts, pages)

    if args.dry_run:
        print(f"[maintain] prompt is {len(user)} chars (diff {len(diff)}); --dry-run: not calling the model")
        return

    reply = llm.chat(SYSTEM, user, max_tokens=8192)
    changes = parse_json(reply)

    if not isinstance(changes, dict) or not changes:
        print("[maintain] the model reported no page changes")
        return

    tc.load()
    for path, content in changes.items():
        if not path.endswith(".en.md") or ".." in path:
            print(f"[maintain] SKIP bad path {path!r}", file=sys.stderr)
            continue
        en = MANUAL / path
        es_file = en.with_name(en.name.replace(".en.md", ".es.md"))
        old_en = pages.get(path, "")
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
