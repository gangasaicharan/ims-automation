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
    ims.spec.ts       # @ims tests
    i693.spec.ts      # @i693 tests
  playwright.config.ts
  package.json
```
