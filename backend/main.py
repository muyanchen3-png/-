from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import os
from datetime import datetime, timedelta
from dotenv import load_dotenv
from agents import (
    generate_leave_note as ai_leave_note,
    generate_trip_plan as ai_trip_plan,
    generate_chat_reply as ai_chat_reply,
)

load_dotenv()

app = FastAPI(
    title="云端巡航",
    description="特价机票发现与行程规划",
    version="1.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def generate_weather(city: str, start_date: str):
    weather_conditions = ["晴", "多云", "阴", "小雨", "中雨"]
    forecast = []
    start = datetime.strptime(start_date, "%Y-%m-%d")
    for i in range(7):
        date = start + timedelta(days=i)
        temp_min = 15 + i % 5
        temp_max = 25 + i % 4
        condition = weather_conditions[i % len(weather_conditions)]
        forecast.append(
            {
                "date": date.strftime("%Y-%m-%d"),
                "temp": f"{temp_min}-{temp_max}°C",
                "condition": condition,
            }
        )
    return {"city": city, "forecast": forecast}


CITY_COORDS = {
    "北京": {"lat": 39.9042, "lng": 116.4074},
    "上海": {"lat": 31.2304, "lng": 121.4737},
    "广州": {"lat": 23.1291, "lng": 113.2644},
    "深圳": {"lat": 22.5431, "lng": 114.0579},
    "成都": {"lat": 30.5728, "lng": 104.0668},
    "杭州": {"lat": 30.2741, "lng": 120.1551},
    "西安": {"lat": 34.3416, "lng": 108.9398},
    "重庆": {"lat": 29.5630, "lng": 106.5516},
    "武汉": {"lat": 30.5928, "lng": 114.3055},
    "南京": {"lat": 32.0603, "lng": 118.7969},
    "厦门": {"lat": 24.4798, "lng": 118.0819},
    "三亚": {"lat": 18.2528, "lng": 109.5119},
    "青岛": {"lat": 36.0671, "lng": 120.3826},
    "昆明": {"lat": 25.0406, "lng": 102.7129},
}

mock_flights = []
cities = list(CITY_COORDS.keys())
airlines = ["中国国航", "南方航空", "东方航空", "海南航空", "深圳航空", "厦门航空"]
tags = [
    "历史冰点价",
    "周末出行",
    "吃货天堂",
    "性价比高",
    "美食之都",
    "文化之旅",
    "看海预警",
    "亲子游",
    "蜜月旅行",
    "商务出行",
]

flight_id = 1
for departure in cities:
    for arrival in cities:
        if departure != arrival:
            for i in range(3):
                base_date = datetime.now() + timedelta(days=7 + i)
                departure_time = base_date.replace(hour=8 + i * 4, minute=0, second=0)
                arrival_time = departure_time + timedelta(hours=2, minutes=30)
                base_price = 299 + (i * 100) + (cities.index(departure) * 50)
                tax_fuel = 50 + 50  # 机建+燃油示意
                baggage_fee = 0  # 基础行李额已含
                total_price = base_price + tax_fuel + baggage_fee
                flight_tags = tags[:2] if i == 0 else tags[2:4] if i == 1 else tags[4:6]
                mock_flights.append(
                    {
                        "id": flight_id,
                        "departure_city": departure,
                        "arrival_city": arrival,
                        "base_price": base_price,
                        "tax_fuel": tax_fuel,
                        "baggage_fee": baggage_fee,
                        "total_price": total_price,
                        "departure_time": departure_time.isoformat(),
                        "arrival_time": arrival_time.isoformat(),
                        "airline": airlines[flight_id % len(airlines)],
                        "tags": flight_tags,
                        "weather": generate_weather(arrival, base_date.strftime("%Y-%m-%d")),
                        "view_count": 100 + flight_id * 5,
                        "expire_hours": 24 - i * 6,
                    }
                )
                flight_id += 1


def find_flight(fid: int):
    for f in mock_flights:
        if f["id"] == fid:
            return f
    return None


mock_alert_history = []
for i in range(50):
    alert_time = datetime.now() - timedelta(hours=i * 2)
    flight = mock_flights[i % len(mock_flights)]
    is_valid = i % 3 != 0
    mock_alert_history.append(
        {
            "id": i + 1,
            "flight_id": flight["id"],
            "push_time": alert_time.isoformat(),
            "departure_city": flight["departure_city"],
            "arrival_city": flight["arrival_city"],
            "price": flight["total_price"],
            "is_valid": is_valid,
            "value_score": 70 + (i % 30),
        }
    )


class SubscribeBody(BaseModel):
    email: str
    departure_city: str
    budget: float
    region: str
    period: str
    frequency: str = ""


class LeaveNoteBody(BaseModel):
    boss_type: str
    flight_id: int


class TripPlanBody(BaseModel):
    flight_id: int
    travel_style: str


class SubscribePatch(BaseModel):
    email: str | None = None
    departure_city: str | None = None
    budget: float | None = None
    region: str | None = None
    period: str | None = None
    frequency: str | None = None


class ChatMessage(BaseModel):
    role: str
    content: str


class ChatBody(BaseModel):
    messages: list[ChatMessage]


# 内存订阅列表（演示）；生产环境可换数据库
subscription_store: list[dict] = []
_next_sub_id = 1


@app.get("/")
def read_root():
    return {"message": "云端巡航 API", "product": "云端巡航"}


@app.get("/api/flights")
def get_flights(departure: str | None = None, max_price: float | None = None):
    rows = mock_flights
    if departure:
        rows = [f for f in rows if f["departure_city"] == departure]
    if max_price is not None:
        rows = [f for f in rows if f["total_price"] <= max_price]
    return {"flights": rows}


@app.get("/api/flights/{flight_id}")
def get_flight(flight_id: int):
    f = find_flight(flight_id)
    if not f:
        raise HTTPException(status_code=404, detail="机票不存在")
    return f


@app.post("/api/subscribe")
def subscribe(body: SubscribeBody):
    global _next_sub_id
    rec = {
        "id": _next_sub_id,
        "email": body.email,
        "departure_city": body.departure_city,
        "budget": body.budget,
        "region": body.region,
        "period": body.period,
        "frequency": body.frequency or "发现即推送",
        "created_at": datetime.now().isoformat(),
    }
    _next_sub_id += 1
    subscription_store.append(rec)
    return {"message": "订阅成功", **rec}


@app.get("/api/subscriptions")
def list_subscriptions():
    return {"subscriptions": list(subscription_store)}


@app.patch("/api/subscriptions/{sub_id}")
def patch_subscription(sub_id: int, body: SubscribePatch):
    for s in subscription_store:
        if s["id"] == sub_id:
            for k, v in body.model_dump(exclude_unset=True).items():
                if v is not None:
                    s[k] = v
            s["updated_at"] = datetime.now().isoformat()
            return s
    raise HTTPException(status_code=404, detail="订阅不存在")


@app.delete("/api/subscriptions/{sub_id}")
def delete_subscription(sub_id: int):
    for i, s in enumerate(subscription_store):
        if s["id"] == sub_id:
            subscription_store.pop(i)
            return {"ok": True}
    raise HTTPException(status_code=404, detail="订阅不存在")


@app.get("/api/ai/status")
def ai_status():
    from llm_client import describe_runtime

    return describe_runtime()


@app.post("/api/ai/chat")
def ai_chat(body: ChatBody):
    msgs = [m.model_dump() for m in body.messages]
    reply = ai_chat_reply(msgs)
    return {"reply": reply}


@app.post("/api/ai/leave-note")
def generate_leave_note(body: LeaveNoteBody):
    flight = find_flight(body.flight_id)
    if not flight:
        raise HTTPException(status_code=404, detail="机票不存在")
    leave_note = ai_leave_note(body.boss_type, flight)
    return {"leave_note": leave_note}


@app.post("/api/ai/trip-plan")
def generate_trip_plan(body: TripPlanBody):
    flight = find_flight(body.flight_id)
    if not flight:
        raise HTTPException(status_code=404, detail="机票不存在")
    trip_plan = ai_trip_plan(flight, body.travel_style)
    return {"trip_plan": trip_plan}


def _value_score_for_price(price: float) -> int:
    return max(0, min(100, int(100 - (price - 250) / 15)))


@app.get("/api/map-data")
def get_map_data(departure_city: str = "北京", budget: float = 1000):
    best_by_city: dict[str, dict] = {}
    for f in mock_flights:
        if f["departure_city"] != departure_city:
            continue
        dest = f["arrival_city"]
        if dest not in CITY_COORDS:
            continue
        tp = f["total_price"]
        if tp > budget:
            continue
        vs = _value_score_for_price(tp)
        if dest not in best_by_city or tp < best_by_city[dest]["price"]:
            c = CITY_COORDS[dest]
            best_by_city[dest] = {
                "city": dest,
                "lat": c["lat"],
                "lng": c["lng"],
                "price": tp,
                "flight_id": f["id"],
                "value_score": vs,
                "airline": f["airline"],
                "departure_time": f["departure_time"],
                "arrival_time": f["arrival_time"],
            }
    return {"map_data": list(best_by_city.values())}


@app.get("/api/alert-history")
def get_alert_history():
    return {"alerts": mock_alert_history}


@app.post("/api/alert-history/{alert_id}/revalidate")
def revalidate_alert(alert_id: int):
    for a in mock_alert_history:
        if a["id"] == alert_id:
            flight = find_flight(a["flight_id"])
            if flight:
                a["is_valid"] = flight["total_price"] == a["price"]
            return {"alert": a}
    raise HTTPException(status_code=404, detail="记录不存在")


@app.post("/api/alert-history/revalidate-all")
def revalidate_all():
    for a in mock_alert_history:
        flight = find_flight(a["flight_id"])
        if flight:
            a["is_valid"] = flight["total_price"] == a["price"]
    return {"alerts": mock_alert_history}


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="0.0.0.0", port=8000)
