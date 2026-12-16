"""Content-hash translation cache for the EN→ES manual translation.

Adapted from the AetherSDR docs engine. Decides whether an English page
needs re-translation by comparing the SHA-256 of the .en.md file with the
hash recorded the last time it was translated successfully. mtime-based
logic over-translates: most regens touch files without changing them. The
hash check skips those entirely.

Cache lives at `tools/state/translation_cache.json`, committed to the repo.

Public API:
- load()
- should_translate(en_path, en_relative_path, es_path) -> bool
- record_translation(en_path, en_relative_path) -> None
- save()
- stats() -> dict
"""
from __future__ import annotations

import datetime
import hashlib
import json
from pathlib import Path

_THIS_DIR = Path(__file__).parent
_CACHE_DIR = _THIS_DIR / "state"
_CACHE_FILE = _CACHE_DIR / "translation_cache.json"

_cache: dict[str, dict[str, str]] = {}
_dirty = False


def load() -> None:
    global _cache, _dirty
    if _CACHE_FILE.exists():
        try:
            _cache = json.loads(_CACHE_FILE.read_text(encoding="utf-8"))
        except json.JSONDecodeError:
            print(f"[translation_cache] WARN: {_CACHE_FILE} is corrupted, "
                  f"starting with an empty cache")
            _cache = {}
    else:
        _cache = {}
    _dirty = False


def _hash_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def should_translate(en_path: Path, en_relative_path: str, es_path: Path) -> bool:
    if not es_path.exists():
        return True
    entry = _cache.get(en_relative_path)
    if entry is None:
        return True
    cached_hash = entry.get("en_sha256")
    if cached_hash is None:
        return True
    return cached_hash != _hash_file(en_path)


def record_translation(en_path: Path, en_relative_path: str) -> None:
    global _dirty
    en_hash = _hash_file(en_path)
    _cache[en_relative_path] = {
        "en_sha256": en_hash,
        "translated_at": datetime.datetime.now(datetime.timezone.utc)
                                  .replace(microsecond=0).isoformat()
                                  .replace("+00:00", "Z"),
    }
    _dirty = True


def save() -> None:
    global _dirty
    if not _dirty:
        return
    _CACHE_DIR.mkdir(parents=True, exist_ok=True)
    sorted_cache = dict(sorted(_cache.items()))
    _CACHE_FILE.write_text(
        json.dumps(sorted_cache, indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )
    _dirty = False


def stats() -> dict[str, int]:
    return {"entries": len(_cache)}


if __name__ == "__main__":
    load()
    print(f"Cache file: {_CACHE_FILE}")
    print(f"Entries: {len(_cache)}")
