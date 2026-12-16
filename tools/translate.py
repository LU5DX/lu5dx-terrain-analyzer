"""EN→ES translation driver for the manual.

Walks every manual/**/*.en.md, decides with the hash cache which pages
actually changed, and translates them to .es.md (rioplatense Spanish) with
the provider chosen by environment variable. Unchanged pages are skipped.

Usage:
    python tools/translate.py            # translate everything that changed
    python tools/translate.py --dry-run  # list what would be translated
    python tools/translate.py guide/inventory.en.md   # one page only

Provider and key, from the environment (no code changes):
    LLM_PROVIDER=deepseek   + DEEPSEEK_API_KEY
    LLM_PROVIDER=openai     + OPENAI_API_KEY
    LLM_PROVIDER=anthropic  + ANTHROPIC_API_KEY
    LLM_MODEL=<id>          # optional model override

The translation is the model's redaction: review it before publishing. UI
labels (tabs, buttons, fields) must match the T.es.* tables in index.html —
check those by hand; the model gets the voice and the terms, not the full
glossary.
"""
from __future__ import annotations

import json
import os
import sys
import urllib.request
from pathlib import Path

import translation_cache as tc

REPO = Path(__file__).parent.parent
MANUAL = REPO / "manual"

SYSTEM = (
    "Sos el traductor del manual de una herramienta de radioaficionado "
    "(análisis de terreno para antenas de HF). Traducí del inglés al español "
    "rioplatense, con voseo: 'podés', 'Hacé clic', 'tildá', 'fijate'. Escribís "
    "como un radioaficionado que le explica a otro: frases cortas, directas, "
    "sin 'delve', sin 'en esta sección veremos', sin pasiva impersonal, sin "
    "listas de más de siete viñetas. Mantené intacto: el Markdown, las "
    "ecuaciones MathJax (\\\\( ... \\\\) y \\\\[ ... \\\\]), el código entre "
    "backticks, las rutas de imágenes y de archivos, las tablas, y las unidades "
    "(m, km, MHz, dBi, dB, °). No agregues ni quites contenido. Devolvé solo el "
    "Markdown traducido, sin comentarios ni encabezados extra."
)

MODELS = {
    "deepseek": ("https://api.deepseek.com/chat/completions", "deepseek-chat"),
    "openai": ("https://api.openai.com/v1/chat/completions", "gpt-4o-mini"),
    "anthropic": ("https://api.anthropic.com/v1/messages", "claude-sonnet-4-5"),
}

KEY_VARS = {
    "deepseek": "DEEPSEEK_API_KEY",
    "openai": "OPENAI_API_KEY",
    "anthropic": "ANTHROPIC_API_KEY",
}


def provider() -> str:
    p = os.environ.get("LLM_PROVIDER", "deepseek").lower()
    if p not in MODELS:
        sys.exit(f"[translate] unknown LLM_PROVIDER '{p}' (deepseek|openai|anthropic)")
    return p


def translate(text: str) -> str:
    prov = provider()
    key = os.environ.get(KEY_VARS[prov], "")
    if not key:
        sys.exit(f"[translate] {KEY_VARS[prov]} is not set")
    model = os.environ.get("LLM_MODEL", MODELS[prov][1])
    endpoint = MODELS[prov][0]

    if prov == "anthropic":
        body = json.dumps({
            "model": model, "max_tokens": 8192, "system": SYSTEM,
            "messages": [{"role": "user", "content": text}],
        }).encode()
        req = urllib.request.Request(
            endpoint, data=body,
            headers={
                "x-api-key": key,
                "anthropic-version": "2023-06-01",
                "content-type": "application/json",
            },
        )
        with urllib.request.urlopen(req, timeout=300) as r:
            out = json.loads(r.read())
        return out["content"][0]["text"]

    body = json.dumps({
        "model": model, "temperature": 0.2,
        "messages": [
            {"role": "system", "content": SYSTEM},
            {"role": "user", "content": text},
        ],
    }).encode()
    req = urllib.request.Request(
        endpoint, data=body,
        headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json"},
    )
    with urllib.request.urlopen(req, timeout=300) as r:
        out = json.loads(r.read())
    return out["choices"][0]["message"]["content"]


def en_files() -> list[Path]:
    return sorted(MANUAL.rglob("*.en.md"))


def rel_key(p: Path) -> str:
    return p.relative_to(MANUAL).as_posix()


def es_path(p: Path) -> Path:
    return p.with_name(p.name.replace(".en.md", ".es.md"))


def main() -> None:
    tc.load()
    only = [a for a in sys.argv[1:] if not a.startswith("--")]
    dry = "--dry-run" in sys.argv

    targets = [Path(REPO / a) for a in only] if only else en_files()
    if only:
        targets = [p for p in targets if p.suffix == ".md" and ".en.md" in p.name]

    todo = []
    for p in targets:
        if not p.exists():
            print(f"[translate] missing: {p}", file=sys.stderr)
            continue
        if tc.should_translate(p, rel_key(p), es_path(p)):
            todo.append(p)

    if dry:
        print(f"[translate] {len(todo)} of {len(targets)} pages need translation:")
        for p in todo:
            print(f"  {rel_key(p)}")
        return

    for p in todo:
        print(f"[translate] {rel_key(p)} ...")
        es = translate(p.read_text(encoding="utf-8"))
        es_path(p).write_text(es, encoding="utf-8")
        tc.record_translation(p, rel_key(p))

    tc.save()
    print(f"[translate] done: {len(todo)} translated, {tc.stats()['entries']} cached")


if __name__ == "__main__":
    main()
