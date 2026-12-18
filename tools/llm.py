"""Shared LLM call for the docs pipeline: provider by env var, one chat() entry point.

LLM_PROVIDER=deepseek|openai|anthropic + the matching *_API_KEY, or LLM_MODEL to
override the model. DeepSeek and OpenAI use their OpenAI-compatible endpoints;
Anthropic uses the messages API. No SDK dependencies. chat() retries transient
failures (network, 5xx, a bad body) a few times before giving up.
"""
import json
import os
import sys
import time
import urllib.request

MODELS = {
    "deepseek": ("https://api.deepseek.com/chat/completions", "deepseek-chat"),
    "openai": ("https://api.openai.com/v1/chat/completions", "gpt-4o-mini"),
    "anthropic": ("https://api.anthropic.com/v1/messages", "claude-sonnet-4-5"),
}
KEY_VARS = {"deepseek": "DEEPSEEK_API_KEY", "openai": "OPENAI_API_KEY", "anthropic": "ANTHROPIC_API_KEY"}


def provider() -> str:
    p = os.environ.get("LLM_PROVIDER", "deepseek").lower()
    if p not in MODELS:
        sys.exit(f"[llm] unknown LLM_PROVIDER '{p}' (deepseek|openai|anthropic)")
    return p


def chat(system: str, user: str, temperature: float = 0.2, max_tokens: int = 8192, retries: int = 3) -> str:
    prov = provider()
    key = os.environ.get(KEY_VARS[prov], "")
    if not key:
        sys.exit(f"[llm] {KEY_VARS[prov]} is not set")
    model = os.environ.get("LLM_MODEL", MODELS[prov][1])
    endpoint = MODELS[prov][0]

    def once() -> str:
        if prov == "anthropic":
            body = json.dumps({"model": model, "max_tokens": max_tokens, "system": system,
                               "messages": [{"role": "user", "content": user}]}).encode()
            req = urllib.request.Request(endpoint, data=body, headers={
                "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json"})
            with urllib.request.urlopen(req, timeout=600) as r:
                out = json.loads(r.read())
            return out["content"][0]["text"]

        body = json.dumps({"model": model, "temperature": temperature, "max_tokens": max_tokens,
                           "messages": [{"role": "system", "content": system},
                                        {"role": "user", "content": user}]}).encode()
        req = urllib.request.Request(endpoint, data=body, headers={
            "Authorization": f"Bearer {key}", "Content-Type": "application/json"})
        with urllib.request.urlopen(req, timeout=600) as r:
            out = json.loads(r.read())
        return out["choices"][0]["message"]["content"]

    last = None
    for attempt in range(retries):
        try:
            return once()
        except Exception as e:  # noqa: BLE001 — retry transient failures, surface the last one
            last = e
            if attempt < retries - 1:
                time.sleep(2 ** attempt)
    raise RuntimeError(f"[llm] gave up after {retries} attempts: {last}")
