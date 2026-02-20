# IMS Test Runner (FastAPI + Playwright)

Simple web UI to run Playwright tests by suite. Uses in-memory job tracking, no database.

## Setup

```bash
cd test-runner
pip install -r requirements.txt
npm install
npx playwright install chromium
cp .env.example .env
# Edit .env: IMS_* for IMS Test; I693_* (or reuse IMS_*) for I-693 Test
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

### Recording new I-693 scripts

To add a new I-693 scenario without reusing the same flow as in `i693.spec.ts`:

1. **Start the recorder** (uses I-693 app URL; ensure `.env` has `I693_BASE_URL` or use the URL below):
   ```bash
   npm run record:i693
   ```
   Or: `npx playwright codegen https://ezmedtech.com`

2. In the opened browser, **log in** (or ignore if you’ll rely on the spec’s `beforeEach` login).

3. **Perform your flow** (e.g. Onboard Patient → Create → fill fields, or a different path).

4. **Copy the generated code** from the Playwright Inspector and paste it into a **new test** in `tests/i693-recorded.spec.ts` (inside the `@i693 I-693 recorded / custom` describe).

5. **Remove duplicate login** – the spec’s `beforeEach` already logs in, so delete any login steps from the pasted code.

6. Run with **I-693 Test** in the UI or: `npm run test:i693`.

## Structure

```
test-runner/
  app.py              # FastAPI backend
  static/index.html   # UI
  tests/
    all-scenarios.spec.ts  # IMS full suite (run by UI "IMS Test")
    i693.spec.ts           # I-693 form app – full suite (login, onboard, form tabs, put on hold, delete)
    i693-recorded.spec.ts # I-693 – add your own scripts by recording (see below)
    support/
      login-helpers.ts     # IMS login
      i693-helpers.ts     # I-693 app login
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
5. **Environment variables** (from your `.env`): `IMS_BASE_URL`, `IMS_ADMIN_EMAIL`, `IMS_ADMIN_PASSWORD`. For I-693 Test: `I693_BASE_URL`, `I693_EMAIL`, `I693_PASSWORD` (or re-use IMS_*). Optionally `IMS_DEMO_DELAY_MS`, `PLAYWRIGHT_BROWSERS_PATH`.
6. Deploy. Open the service URL; use the dashboard to run IMS Test or I-693 Test.

On Render (and in CI), the app **always runs the browser in headless mode** (no display), so the "Headed" option in the UI is ignored there. This avoids the "Missing X server or $DISPLAY" error.

**Free-tier notes:** If the build fails (e.g. during `playwright install chromium`) or tests often time out, switch to a paid instance. Jobs and reports are in-memory only; they are lost when the instance restarts or spins down.

### AWS EC2 (headless)

Deploy the runner on an EC2 instance so tests always run in **headless** mode (no display needed).

1. **Launch an EC2 instance** (Ubuntu 22.04 or Amazon Linux 2), e.g. **t3.small** or larger. Open **port 8000** (or 80) in the security group.

2. **SSH in and install dependencies (Ubuntu):**
   ```bash
   sudo apt-get update
   sudo apt-get install -y python3-pip python3-venv nodejs npm git
   ```

3. **Clone the repo and set up the app:**
   ```bash
   git clone https://github.com/gangasaicharan/ims-automation.git
   cd ims-automation
   python3 -m venv .venv
   source .venv/bin/activate
   pip install -r requirements.txt
   npm ci
   npx playwright install chromium
   ```

4. **Configure environment:**
   ```bash
   cp .env.example .env
   nano .env   # set IMS_BASE_URL, IMS_ADMIN_EMAIL, IMS_ADMIN_PASSWORD
   ```

5. **Run in headless (default):** Leave the UI on "Headless" or don’t pass any display. Start the app:
   ```bash
   uvicorn app:app --host 0.0.0.0 --
   port 8000
   ```
   Open `http://<EC2-public-IP>:8000` and run IMS Test / I-693 Test. The browser runs headless; no X server or Xvfb needed.

6. **Keep it running (optional):** Use systemd or `screen`/`tmux` so the app survives logout:
   ```bash
   # Example systemd unit: /etc/systemd/system/ims-test-runner.service
   [Unit]
   Description=IMS Test Runner
   After=network.target
   [Service]
   Type=simple
   User=ubuntu
   WorkingDirectory=/home/ubuntu/ims-automation
   ExecStart=/home/ubuntu/ims-automation/.venv/bin/uvicorn app:app --host 0.0.0.0 --port 8000
   Restart=on-failure
   [Install]
   WantedBy=multi-user.target
   ```
   Then: `sudo systemctl daemon-reload && sudo systemctl enable --now ims-test-runner`

### AWS (other)

- **Lambda:** Not suitable. Same as Vercel—no browser, no long-running process. Use EC2 instead.
- **Headed mode on EC2:** If you want the "Headed" option in the UI to work, install Xvfb and run under it: `sudo apt-get install -y xvfb` then `xvfb-run -a uvicorn app:app --host 0.0.0.0 --port 8000`. Otherwise keep using Headless.

### Other options

- **Railway** – Web Service: same build/start idea, set env vars. No free tier for long-running services but straightforward.
- **Fly.io / VPS** – Full control; install Python, Node, Playwright, then `uvicorn app:app --host 0.0.0.0 --port 8000`. For headed on Linux, use `xvfb-run` as above.

For **Vercel static-only** (UI only): use `vercel.json`; Run buttons need a backend hosted elsewhere (e.g. Render or Railway).
