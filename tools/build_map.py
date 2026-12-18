"""Extract the UI text tables (T.es / T.en) into a compact JSON map.

The maintenance agent reads this instead of the app source: to keep the manual
in step with the app it only needs the visible strings, not the code. The tables
live in i18n.js (the module that holds `export const T = { es: {...}, en: {...} }`
and the later `Object.assign(T.es, {...})` / `Object.assign(T.en, {...})` blocks),
so this parser reads a clean file of only the strings — no app code to confuse it.

Usage:
    python tools/build_map.py
Writes tools/state/texts.json: {"es": {key: "..."}, "en": {key: "..."}}.
"""
import json
import re
from pathlib import Path

ROOT = Path(__file__).parent.parent
I18N = ROOT / "i18n.js"
OUT = ROOT / "tools" / "state" / "texts.json"

ENTRY = re.compile(r"([A-Za-z_][A-Za-z0-9_]*):\s*'((?:[^'\\]|\\.)*)'")


def _braced_end(s: str, open_idx: int) -> int:
    """s[open_idx] is '{'; return the index just past the matching '}'."""
    depth = 0
    i = open_idx
    quote = None
    while i < len(s):
        c = s[i]
        if quote:
            if c == "\\":
                i += 2
                continue
            if c == quote:
                quote = None
        elif c in "'\"`":
            quote = c
        elif c == "{":
            depth += 1
        elif c == "}":
            depth -= 1
            if depth == 0:
                return i + 1
        i += 1
    raise ValueError("unbalanced braces")


def _strings_in(block: str) -> dict:
    out = {}
    for km in ENTRY.finditer(block):
        val = km.group(2).replace("\\'", "'").replace("\\n", "\n")
        out[km.group(1)] = val
    return out


def extract() -> dict:
    s = I18N.read_text(encoding="utf-8")
    langs = {"es": {}, "en": {}}
    # patterns that open an es/en table: `es: {`, `en: {` (the literal) and Object.assign(T.es, { / T.en, {
    openers = {
        "es": [r"\bes:\s*\{", r"Object\.assign\(T\.es,\s*\{"],
        "en": [r"\ben:\s*\{", r"Object\.assign\(T\.en,\s*\{"],
    }
    for lang, pats in openers.items():
        for pat in pats:
            for m in re.finditer(pat, s):
                brace = s.find("{", m.start())
                end = _braced_end(s, brace)
                langs[lang].update(_strings_in(s[brace:end]))
    return langs


if __name__ == "__main__":
    langs = extract()
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(langs, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"{len(langs['es'])} es keys, {len(langs['en'])} en keys -> {OUT}")
