from __future__ import annotations

import random

from langchain_core.messages import HumanMessage, SystemMessage

from langchain_service import invoke_cruise_chat, invoke_messages
from llm_client import is_llm_configured


def _fallback_leave_note(boss_type: str, flight_info: dict) -> str:
    date = str(flight_info.get("departure_time", ""))[:10]
    city = flight_info.get("arrival_city", "")
    dep = flight_info.get("departure_city", "")
    airline = flight_info.get("airline", "")
    boss_hint = {"严肃型": "越像不可抗力越好", "感性型": "越像情感综艺越好", "利益导向型": "越像商业路演越好"}.get(
        boss_type, "越离谱越好"
    )
    pool = [
        f"领导好，{date}那天我必须在{dep}机场完成「人类与行李箱重力势能和解」现场实验，后续行程指向{city}，航司{airline}已给我发了精神股东证，恳请批假让我把实验做完（{boss_hint}）。",
        f"尊敬的老板，我收到线报：{city}在{date}会下一种只有本人到场才能看见的「特价雨」，关系到本人年度运势，机票都买了，您就当支持员工封建迷信现代化改造吧（老板类型：{boss_type}）。",
        f"申请{date}请假：我家路由器托梦说想去{city}看看海，我得护送它完成数字游民签证，从{dep}出发的航班{airline}已经给它升舱了，我不跟着会触发家庭局域网罢工。",
        f"{date}我要去{city}参加「反内卷联盟」秘密集训，从{dep}飞过去是组织安排的暗号航线，批了我回来给您带一杯不加班奶茶。",
        f"坦白讲，{date}我订了去{city}的票主要是为了逃避办公室盆栽对我的冷暴力，{airline}说再不去积分会过期成心灵创伤——{boss_type}老板您最懂这种职场玄学。",
    ]
    return random.choice(pool)


def generate_leave_note(boss_type: str, flight_info: dict) -> str:
    if not is_llm_configured():
        return _fallback_leave_note(boss_type, flight_info)

    f = flight_info
    system = SystemMessage(
        content=(
            "你是「请假条脑洞生成器」，专门写离谱、搞笑、但还能硬着头皮念给老板听的请假理由。"
            "要求：中文一段 150～320 字；必须自然嵌入航班事实（出发地、目的地、日期、航司、全包价其一或多项）；"
            "语气要荒诞有梗，可以夸张比喻、伪科学、假纪录片旁白、职场黑色幽默；"
            "禁止辱骂、歧视、涉黄涉政；不要分点、不要标题、不要 Markdown。"
            f"老板被描述为「{boss_type}」：严肃型就假装很正经地胡说八道；感性型就戏剧化抒情；利益导向型就硬扯ROI、战略、生态闭环。"
        )
    )
    user = HumanMessage(
        content=(
            f"帮我写请假正文。老板类型：{boss_type}。\n"
            f"航班：{f.get('departure_city')} → {f.get('arrival_city')}，"
            f"出发 {f.get('departure_time')}，到达 {f.get('arrival_time')}，"
            f"航司 {f.get('airline')}，全包价约 ¥{f.get('total_price')}。\n"
            "要奇奇怪怪、越难绷越好，但别真的让我被开除。"
        )
    )
    try:
        return invoke_messages([system, user], temperature=0.92, max_tokens=640)
    except Exception:
        return _fallback_leave_note(boss_type, flight_info)


def _fallback_trip_plan(flight_info: dict, travel_style: str) -> str:
    city = flight_info.get("arrival_city", "")
    plans = {
        "特种兵打卡": f"{city}3天行程：\n第1天：抵达机场，入住酒店，市区主要景点打卡\n第2天：深度游览著名景点，晚上品尝当地美食\n第3天：购物，返程",
        "慵懒躺平": f"{city}3天行程：\n第1天：抵达机场，入住酒店，休息调整\n第2天：睡到自然醒，海边/公园放松，晚上漫步市区\n第3天：自由活动，返程",
        "吃货扫街": f"{city}3天行程：\n第1天：抵达机场，入住酒店，开始美食探索\n第2天：全天美食之旅，品尝当地特色小吃\n第3天：购买当地特产，返程",
        "文艺看展": f"{city}3天行程：\n第1天：抵达机场，入住酒店，参观艺术展览\n第2天：博物馆、美术馆深度游\n第3天：文创街区打卡，返程",
    }
    return plans.get(travel_style, plans["特种兵打卡"])


def generate_trip_plan(flight_info: dict, travel_style: str) -> dict:
    if not is_llm_configured():
        return {"plan": _fallback_trip_plan(flight_info, travel_style)}

    f = flight_info
    system = SystemMessage(content="你只输出中文行程规划正文，不要寒暄、不要 JSON。")
    user = HumanMessage(
        content=(
            f"你是旅行规划师。旅行风格：{travel_style}。\n"
            f"目的地：{f.get('arrival_city')}，抵达参考 {f.get('arrival_time')}，返程时间可自行假设与航班衔接。\n"
            "输出 3 天行程，严格格式：\n"
            "第1天：一句话主题\n- 活动\n第2天：...\n第3天：...\n"
            "每天下面 2～4 条「- 」开头的短句。"
        )
    )
    try:
        text = invoke_messages([system, user], temperature=0.82, max_tokens=1024)
        return {"plan": text or _fallback_trip_plan(flight_info, travel_style)}
    except Exception:
        return {"plan": _fallback_trip_plan(flight_info, travel_style)}


def generate_chat_reply(messages: list[dict]) -> str:
    """巡航对话：LangChain ChatOpenAI 多轮。"""
    if not is_llm_configured():
        return "当前未配置大模型密钥（ANTHROPIC_API_KEY / SILICONFLOW_API_KEY 等），无法对话。请在 backend 目录配置 .env 后重启服务。"
    safe = [
        {"role": m["role"], "content": str(m["content"])[:8000]}
        for m in messages
        if m.get("role") in ("user", "assistant") and str(m.get("content", "")).strip()
    ]
    if not safe:
        return "请发送有效消息。"
    try:
        return invoke_cruise_chat(safe)
    except Exception as e:
        return f"调用模型失败：{e!s}。请检查密钥、网络与 BASE_URL。"
