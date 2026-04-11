# 云端巡航 - 特价机票发现平台

基于 Python + React 的前后端分离应用，用于发现特价机票、生成行程规划和智能对话。

## 功能特性

- **灵感捡漏地图**：可视化展示不同城市的特价机票价格
- **真实底价透视流**：展示机票详情，包括价格、航班信息和天气预测
- **推送历史列表**：查看历史推送的特价机票信息
- **订阅雷达**：通过邮箱订阅特价机票推送
- **AI 工具**：生成请假条和行程规划
- **动态行程单**：创建和管理旅行行程，支持导出为图片
- **巡航对话**：与 AI 助手交流，获取旅行建议

## 技术栈

- **后端**：Python、FastAPI、LangChain
- **前端**：React、Vite、Material-UI、Leaflet
- **API**：SiliconFlow OpenAI 兼容接口

## 快速开始

### 方法一：一键启动（推荐）

```bash
# 在项目根目录执行
bash run_all.sh
```

脚本会自动安装依赖并启动前后端服务。

### 方法二：手动启动

1. **安装后端依赖**

```bash
cd backend
pip install -r requirements.txt
```

2. **安装前端依赖**

```bash
cd frontend
npm install
```

3. **配置环境变量**

复制 `backend/.env.example` 为 `backend/.env` 并填写 API 密钥：

```env
SILICONFLOW_API_KEY=your_api_key
SILICONFLOW_BASE_URL=https://api.siliconflow.cn/v1
SILICONFLOW_MODEL=Qwen/Qwen2.5-14B-Instruct
```

4. **启动后端服务**

```bash
cd backend
python main.py
```

5. **启动前端服务**

```bash
cd frontend
npm run dev
```

## 项目结构

```
├── backend/         # 后端代码
│   ├── main.py      # FastAPI 应用入口
│   ├── agents.py    # AI 相关功能
│   ├── llm_client.py # LLM 客户端
│   └── requirements.txt # 后端依赖
├── frontend/        # 前端代码
│   ├── src/         # 前端源码
│   ├── package.json # 前端依赖
│   └── vite.config.js # Vite 配置
├── run_all.py       # 启动脚本
├── run_all.sh       # 一键启动脚本
└── README.md        # 项目说明
```

## API 接口

- `GET /api/flights` - 获取机票列表
- `GET /api/map-data` - 获取地图数据
- `POST /api/subscribe` - 订阅特价机票
- `GET /api/alert-history` - 获取推送历史
- `POST /api/ai/leave-note` - 生成请假条
- `POST /api/ai/trip-plan` - 生成行程规划
- `POST /api/ai/chat` - 与 AI 对话

## 注意事项

- 本项目使用 SiliconFlow API，需要配置有效的 API 密钥
- 所有数据均为模拟数据，仅供演示使用
- 前端服务默认运行在 http://localhost:5173
- 后端服务默认运行在 http://localhost:8000

## 贡献

欢迎提交 Issue 和 Pull Request！

## 许可证

MIT
