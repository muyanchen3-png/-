"""
LangChain + ChatOpenAI（OpenAI 兼容端点，默认 SiliconFlow）。
对话与部分生成能力统一走 invoke，便于后续加链、记忆、工具。
"""
from __future__ import annotations

from typing import Sequence

from langchain_core.messages import AIMessage, BaseMessage, HumanMessage, SystemMessage
from langchain_openai import ChatOpenAI
from langchain.agents import create_agent
from llm_client import _pick_api_key, _pick_base_url, _pick_model, is_llm_configured


def get_chat_model(*, temperature: float = 0.7, max_tokens: int = 2048) -> ChatOpenAI:
    if not is_llm_configured():
        raise RuntimeError("LLM_NOT_CONFIGURED")
    return ChatOpenAI(
        model=_pick_model(),
        api_key=_pick_api_key(),
        base_url=_pick_base_url(),
        temperature=temperature,
        max_tokens=max_tokens,
    )


def invoke_messages(messages: Sequence[BaseMessage], *, temperature: float = 0.7, max_tokens: int = 2048) -> str:
    llm = get_chat_model(temperature=temperature, max_tokens=max_tokens)
    # 直接调用LLM，不使用agent
    resp = llm.invoke(list(messages))
    text = getattr(resp, "content", None) or ""
    if isinstance(text, list):
        text = "".join(str(x) for x in text)
    return str(text).strip()


def invoke_cruise_chat(user_assistant_pairs: list[dict]) -> str:
    """user/assistant 交替的 dict -> LangChain 消息，再 invoke。"""
    system = SystemMessage(
        content=(
            "你是「云端巡航」里的旅行与摸鱼顾问，说话轻松有梗，可以玩梗但不要人身攻击、不要歧视。"
            "用户会问机票、订阅、行程；用中文简洁回答，需要时分点，但不要长篇大论。"
        )
    )
    msgs: list[BaseMessage] = [system]
    for m in user_assistant_pairs[-24:]:
        role, content = m.get("role"), str(m.get("content", "")).strip()
        if not content:
            continue
        if role == "user":
            msgs.append(HumanMessage(content=content))
        elif role == "assistant":
            msgs.append(AIMessage(content=content))
    if len(msgs) <= 1:
        return "请发送有效消息。"
    return invoke_messages(msgs, temperature=0.72, max_tokens=2048)
