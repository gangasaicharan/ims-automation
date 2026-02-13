"""
FastAPI-based Playwright test runner.
Runs tests in background, tracks job status in memory.
"""
import asyncio
import os
import uuid
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

app = FastAPI(title="IMS Test Runner")

RUNNER_ROOT = Path(__file__).resolve().parent
REPORTS_DIR = RUNNER_ROOT / "reports" / "html"

# In-memory job store: job_id -> {status, output, exit_code, report_ready, error}
jobs: dict[str, dict] = {}


class RunRequest(BaseModel):
    headed: bool = False


SUITES = ("ims", "i693")


@app.post("/run/{suite}")
async def run_suite(suite: str, body: RunRequest | None = None):
    """Start a test run. Returns job_id immediately."""
    if suite not in SUITES:
        raise HTTPException(404, f"Unknown suite: {suite}")

    job_id = str(uuid.uuid4())[:8]
    jobs[job_id] = {
        "status": "queued",
        "output": [],
        "exit_code": None,
        "report_ready": False,
        "error": None,
    }

    headed = body.headed if body else False
    if os.environ.get("RENDER") or os.environ.get("CI"):
        headed = False  # No display on Render/CI; always headless
    asyncio.create_task(_execute_run(job_id, suite, headed))
    return {"job_id": job_id, "status": "queued"}


@app.get("/status/{job_id}")
async def get_status(job_id: str):
    """Get job status and latest output."""
    if job_id not in jobs:
        raise HTTPException(404, "Job not found")

    j = jobs[job_id]
    return {
        "job_id": job_id,
        "status": j["status"],
        "output": "\n".join(j["output"][-100:]),  # last 100 lines
        "exit_code": j["exit_code"],
        "report_url": "/reports/index.html" if j.get("report_ready") else None,
    }


REPORTS_DIR.mkdir(parents=True, exist_ok=True)


async def _execute_run(job_id: str, suite: str, headed: bool):
    """Run Playwright in subprocess, update job status."""
    jobs[job_id]["status"] = "running"

    if suite == "ims":
        cmd = ["npx", "playwright", "test", "tests/all-scenarios.spec.ts"]
    elif suite == "i693":
        cmd = ["npx", "playwright", "test", "--grep", "@i693"]
    else:
        tag = f"@{suite}"
        cmd = ["npx", "playwright", "test", "--grep", tag]
    if headed:
        cmd.append("--headed")

    env = os.environ.copy()
    env.setdefault("PLAYWRIGHT_BROWSERS_PATH", str(RUNNER_ROOT / ".playwright-browsers"))

    proc = await asyncio.create_subprocess_exec(
        *cmd,
        cwd=str(RUNNER_ROOT),
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.STDOUT,
        env=env,
    )

    while True:
        line = await proc.stdout.readline()
        if not line:
            break
        text = line.decode("utf-8", errors="replace").rstrip()
        jobs[job_id]["output"].append(text)

    exit_code = await proc.wait()
    jobs[job_id]["exit_code"] = exit_code
    jobs[job_id]["status"] = "passed" if exit_code == 0 else "failed"
    jobs[job_id]["report_ready"] = (REPORTS_DIR / "index.html").exists()


@app.get("/")
async def index():
    return FileResponse(RUNNER_ROOT / "static" / "index.html")


app.mount("/static", StaticFiles(directory=RUNNER_ROOT / "static"), name="static")
app.mount("/reports", StaticFiles(directory=REPORTS_DIR), name="reports")
