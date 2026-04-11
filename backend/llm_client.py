"""
OpenAI 兼容 POST {base}/chat/completions（SiliconFlow、OpenAI 等）。

推荐环境变量（与你在终端 export 的一致）：
  export ANTHROPIC_API_KEY="sk-..."
  export ANTHROPIC_BASE_URL="https://api.siliconflow.cn/v1"
  export ANTHROPIC_MODEL="Qwen/Qwen2.5-14B-Instruct"

也可使用别名（优先级见 _config）：
  SILICONFLOW_API_KEY / SILICONFLOW_BASE_URL / SILICONFLOW_MODEL

说明：若 ANTHROPIC_BASE_URL 误设为阿里云 DashScope 的 anthropic 兼容地址
（如 dashscope.aliyuncs.com/.../anthropic），与本客户端使用的 OpenAI 路径
/chat/completions 不一致，会导致 404。此时会自动回退到 SiliconFlow 默认域名
（可用 FORCE_ANTHROPIC_BASE_URL=1 强制使用你配置的任意 BASE）。
"""
from __future__ import annotations

import os
from typing import Any

import httpx

DEFAULT_SILICONFLOW_BASE = "https://api.siliconflow.cn/v1"
DEFAULT_MODEL = "Qwen/Qwen2.5-14B-Instruct"


def _is_dashscope_anthropic_base(url: str) -> bool:
    u = url.lower()
    return "dashscope.aliyuncs.com" in u or "/apps/anthropic" in u


def _pick_base_url() -> str:
    """SILICONFLOW_BASE_URL > 可用的 ANTHROPIC_BASE_URL > 默认 SiliconFlow。"""
    if os.getenv("FORCE_ANTHROPIC_BASE_URL") == "1":
        raw = (os.getenv("ANTHROPIC_BASE_URL") or DEFAULT_SILICONFLOW_BASE).strip().rstrip("/")
        return raw or DEFAULT_SILICONFLOW_BASE

    sf = (os.getenv("SILICONFLOW_BASE_URL") or "").strip().rstrip("/")
    if sf:
        return sf

    ab = (os.getenv("ANTHROPIC_BASE_URL") or "").strip().rstrip("/")
    if ab and not _is_dashscope_anthropic_base(ab):
        return ab

    # 误配 DashScope 或未设置：走 SiliconFlow 官方 OpenAI 兼容域名
    return DEFAULT_SILICONFLOW_BASE


def _pick_api_key() -> str | None:
    return (
        (os.getenv("SILICONFLOW_API_KEY") or "").strip()
        or (os.getenv("ANTHROPIC_API_KEY") or "").strip()
        or (os.getenv("OPENAI_API_KEY") or "").strip()
        or None
    )


def _pick_model() -> str:
    return (
        (os.getenv("SILICONFLOW_MODEL") or "").strip()
        or (os.getenv("ANTHROPIC_MODEL") or "").strip()
        or DEFAULT_MODEL
    )


def _config() -> tuple[str | None, str, str]:
    return _pick_api_key(), _pick_base_url(), _pick_model()


def is_llm_configured() -> bool:
    return bool(_config()[0])


def describe_runtime() -> dict:
    """供 /api/ai/status 展示（不含密钥）。"""
    key, base, model = _config()
    return {
        "llm_configured": bool(key),
        "llm_base_url": base,
        "llm_model": model,
        "chat_engine": "langchain+ChatOpenAI",
    }


def chat_completion(messages: list[dict[str, Any]], temperature: float = 0.65, max_tokens: int = 2048) -> str:
    """同步调用 chat/completions，返回 assistant 文本。"""
    api_key, base, model = _config()
    if not api_key:
        raise RuntimeError("LLM_NOT_CONFIGURED")

    url = f"{base.rstrip('/')}/chat/completions"
    payload = {
        "model": model,
        "messages": messages,
        "temperature": temperature,
        "max_tokens": max_tokens,
    }
    with httpx.Client(timeout=120.0) as client:
        r = client.post(
            url,
            headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"},
            json=payload,
        )
        r.raise_for_status()
        data = r.json()
    try:
        return (data["choices"][0]["message"]["content"] or "").strip()
    except (KeyError, IndexError, TypeError) as e:
        raise RuntimeError(f"LLM_RESPONSE_PARSE: {data}") from e
