#!/usr/bin/env python3
"""
一键启动：后端 FastAPI + 前端 Vite，并自动打开浏览器访问前端页面。

运行方式（任选其一）：
  - 终端：cd 到项目根目录后执行  python3 run_all.py
  - macOS：bash run_all.sh   （自动选用 /opt/miniconda3/bin/python 或系统 python3）
  - Cursor：Run Python File 运行本文件

注意：conda activate 必须一行写完再回车；若在 activate 过程中按 Ctrl+C，会看到 conda
内部的 KeyboardInterrupt 堆栈，与本脚本无关。
"""
from __future__ import annotations

import shutil
import signal
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent
BACKEND_DIR = ROOT / "backend"
FRONTEND_DIR = ROOT / "frontend"

FRONTEND_URL = "http://127.0.0.1:5173"
BACKEND_PORT = 8000

_children: list[subprocess.Popen] = []


def _stop_children() -> None:
    for p in _children:
        if p.poll() is None:
            p.terminate()
            try:
                p.wait(timeout=3)
            except subprocess.TimeoutExpired:
                p.kill()


def _on_signal(*_: object) -> None:
    _stop_children()
    sys.exit(130)


def main() -> None:
    if not BACKEND_DIR.is_dir() or not (BACKEND_DIR / "main.py").is_file():
        print("未找到 backend/main.py，请在项目根目录运行本脚本。", file=sys.stderr)
        sys.exit(1)
    if not FRONTEND_DIR.is_dir() or not (FRONTEND_DIR / "package.json").is_file():
        print("未找到 frontend/package.json，请在项目根目录运行本脚本。", file=sys.stderr)
        sys.exit(1)

    npm = shutil.which("npm")
    if not npm:
        print("未找到 npm，请先安装 Node.js。", file=sys.stderr)
        sys.exit(1)

    signal.signal(signal.SIGINT, _on_signal)
    signal.signal(signal.SIGTERM, _on_signal)

    print("启动后端: uvicorn main:app --port", BACKEND_PORT)
    be = subprocess.Popen(
        [
            sys.executable,
            "-m",
            "uvicorn",
            "main:app",
            "--host",
            "127.0.0.1",
            "--port",
            str(BACKEND_PORT),
        ],
        cwd=str(BACKEND_DIR),
    )
    _children.append(be)
    time.sleep(1.2)
    if be.poll() is not None:
        print("后端启动失败，请检查依赖: pip install -r backend/requirements.txt", file=sys.stderr)
        sys.exit(1)

    print("启动前端: npm run dev（就绪后自动打开浏览器）")
    fe = subprocess.Popen(
        [
            npm,
            "run",
            "dev",
            "--",
            "--host",
            "127.0.0.1",
            "--port",
            "5173",
            "--open",
        ],
        cwd=str(FRONTEND_DIR),
    )
    _children.append(fe)

    print(f"前端地址: {FRONTEND_URL}")
    print("按 Ctrl+C 结束前后端进程。\n")

    try:
        code = fe.wait()
    finally:
        _stop_children()
    sys.exit(code if code is not None else 0)


if __name__ == "__main__":
    main()
