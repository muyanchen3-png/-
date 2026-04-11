#!/bin/bash
# 在项目根目录双击或在终端执行: bash run_all.sh
# 一键启动前后端服务，自动安装依赖
set -e
cd "$(dirname "$0")"

# 检查 Python
if [[ -x "/opt/miniconda3/bin/python" ]]; then
  PY="/opt/miniconda3/bin/python"
elif command -v python3 >/dev/null 2>&1; then
  PY="$(command -v python3)"
else
  echo "未找到 Python，请安装 Miniconda 或 python3。" >&2
  exit 1
fi

echo "使用 Python: $PY"

# 检查 Node.js
if ! command -v npm >/dev/null 2>&1; then
  echo "未找到 npm，请安装 Node.js。" >&2
  exit 1
fi

echo "Node.js 已安装"

# 安装后端依赖
echo "正在安装后端依赖..."
"$PY" -m pip install -r backend/requirements.txt

# 安装前端依赖
echo "正在安装前端依赖..."
npm install --prefix frontend

# 启动服务
echo "依赖安装完成，启动服务..."
exec "$PY" run_all.py
