# IMS Test Runner (FastAPI + Playwright)

Simple web UI to run Playwright tests by suite. Uses in-memory job tracking, no database.

## Setup

```bash
cd test-runner
pip install -r requirements.txt
npm install
npx playwright install chromium
cp .env.example .env
# Edit .env with IMS_ADMIN_EMAIL and IMS_ADMIN_PASSWORD
```

## Run

```bash
uvicorn app:app --reload --port 8000
```

Open http://localhost:8000

## Usage

- **IMS Test** / **I-693 Test**: Run tests tagged with `@ims` or `@i693`
- **Headless / Headed**: Toggle browser visibility
- Status updates (queued → running → passed/failed) stream in the UI
- After completion, click **View HTML Report** for the Playwright report

## Structure

```
test-runner/
  app.py              # FastAPI backend
  static/index.html   # UI
  tests/
    all-scenarios.spec.ts  # IMS full suite (run by UI "IMS Test")
    i693.spec.ts      # @i693 tests
  playwright.config.ts
  package.json
```

## Deployment

**Vercel:** The **test runner does not work** on Vercel. Running tests uses Playwright (Chromium), which is not available in Vercel’s serverless environment. You can deploy only the **static UI** (see `vercel.json`); the Run buttons will fail without a backend.

### Render

1. Create a **Web Service**, connect your repo, root directory `test-runner` (or repo root if this is the whole repo).
2. **Instance type**
   - **Free ($0):** 512 MB RAM, 0.1 CPU. Free instances **spin down** after ~15 min inactivity (first request after that is a slow cold start). Playwright + Chromium may be tight on 512 MB; if builds or test runs fail with out-of-memory or timeouts, use a paid instance.
   - **Paid (e.g. Starter):** More RAM and CPU, no spin-down, better for running the full IMS suite reliably.
3. **Build command**
   ```bash
   pip install -r requirements.txt && npm ci && npx playwright install chromium
   ```
4. **Start command**
   ```bash
   uvicorn app:app --host 0.0.0.0 --port $PORT
   ```
5. **Environment variables** (from your `.env`): `IMS_BASE_URL`, `IMS_ADMIN_EMAIL`, `IMS_ADMIN_PASSWORD`. Optionally `IMS_DEMO_DELAY_MS`, `PLAYWRIGHT_BROWSERS_PATH`.
6. Deploy. Open the service URL; use the dashboard to run IMS Test or I-693 Test.

On Render (and in CI), the app **always runs the browser in headless mode** (no display), so the "Headed" option in the UI is ignored there. This avoids the "Missing X server or $DISPLAY" error.

**Free-tier notes:** If the build fails (e.g. during `playwright install chromium`) or tests often time out, switch to a paid instance. Jobs and reports are in-memory only; they are lost when the instance restarts or spins down.

### AWS

- **Lambda:** Not suitable. Same as Vercel—no browser, no long-running process. Use EC2/ECS instead.
- **EC2 / ECS / Lightsail (VM or container):** The runner works. Install Python, Node, Playwright, and Chromium; start with `uvicorn app:app --host 0.0.0.0 --port 8000`.

  **Headed mode on AWS:** By default the instance has no display (no X server), so selecting "Headed" in the UI would fail with "Missing X server or $DISPLAY". To allow headed runs (browser with a virtual display), install **Xvfb** and start the app under it:
  ```bash
  sudo apt-get install -y xvfb
  xvfb-run -a uvicorn app:app --host 0.0.0.0 --port 8000
  ```
  Then the "Headed" option in the UI will work (the browser runs on a virtual display; you still won’t see the window unless you attach a desktop). Without Xvfb, leave the UI on "Headless"—tests run normally.

### Other options

- **Railway** – Web Service: same build/start idea, set env vars. No free tier for long-running services but straightforward.
- **Fly.io / VPS** – Full control; install Python, Node, Playwright, then `uvicorn app:app --host 0.0.0.0 --port 8000`. For headed on Linux, use `xvfb-run` as above.

For **Vercel static-only** (UI only): use `vercel.json`; Run buttons need a backend hosted elsewhere (e.g. Render or Railway).
