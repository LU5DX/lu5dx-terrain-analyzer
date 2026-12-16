"""EN→ES translation driver for the manual.

Walks every manual/**/*.en.md, decides with the hash cache which pages actually
changed, and translates them to .es.md (rioplatense Spanish) with the provider
chosen by environment variable. Unchanged pages are skipped.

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
labels (tabs, buttons, fields) come from tools/state/texts.json (the T.es.*
tables in index.html) and are handed to the model verbatim, so they are kept
exact.
"""
import json
import sys
from pathlib import Path

import llm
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


def glossary() -> str:
    """The exact English→Spanish UI labels from index.html, as a compact list.

    The manual refers to buttons, tabs, fields and warnings by the name the app
    shows. Those names must never be invented or re-translated by the model, so
    we hand them over verbatim. Returns '' if the text map is not available.
    """
    try:
        data = json.loads((REPO / "tools" / "state" / "texts.json").read_text(encoding="utf-8"))
    except Exception:
        return ""
    en, es = data.get("en", {}), data.get("es", {})
    pairs, seen = [], set()
    for k in en:
        e, s = en[k], es.get(k)
        if isinstance(e, str) and isinstance(s, str) and 1 <= len(e) <= 60 and e != s:
            if e not in seen:
                seen.add(e)
                pairs.append(f"{e} → {s}")
    return "\n".join(pairs)


def translate(text: str) -> str:
    g = glossary()
    sys_prompt = SYSTEM
    if g:
        sys_prompt += (
            "\n\nEtiquetas de la interfaz (inglés → español EXACTO). Si el texto "
            "menciona un botón, pestaña, campo o aviso de la interfaz, usá el "
            "nombre español exacto de esta lista. Nunca lo traduzcas ni lo "
            "inventes:\n" + g
        )
    return llm.chat(sys_prompt, text)


def en_files() -> list:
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
