# StudyTrace

Study tracking and accountability for two.

## Run it on your computer

You need Python 3.12 or newer, Node 22.22 or newer, and PostgreSQL.

Create a database first (in `psql` or pgAdmin):

    CREATE USER studytrace WITH PASSWORD 'studytrace';
    CREATE DATABASE studytrace OWNER studytrace;

Backend, in one terminal:

    cd backend
    python -m venv .venv
    .venv\Scripts\activate          # Windows
    source .venv/bin/activate       # macOS / Linux
    pip install -r requirements-dev.txt
    copy .env.example .env          # macOS / Linux: cp .env.example .env
    # open .env and set SECRET_KEY
    alembic upgrade head
    uvicorn app.main:app --reload

Frontend, in a second terminal:

    cd frontend
    npm ci
    npm run dev

Open http://localhost:5173. API docs are at http://localhost:8000/docs.

## Tests

    cd backend
    pytest

Tests use a local SQLite file by default. To run them on PostgreSQL, set `DATABASE_URL`
to a separate, empty database. The tests drop all tables, so never use your real one.

## Deploy

1. Database: create a Supabase project and copy its session pooler connection string.
2. Render web service, root directory `backend`:
   - Build: `pip install -r requirements.txt`
   - Start: `alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port $PORT`
   - Variables: `DATABASE_URL`, `SECRET_KEY`, `REGISTRATION_CODE`, `COOKIE_SECURE=true`,
     `CORS_ORIGINS=<your Vercel address>`, `PYTHON_VERSION=3.13.5`
3. Put your Render address in `frontend/vercel.json`, then import the repo in Vercel
   with root directory `frontend`.

## Progress

Done (Phase 1): setup, accounts, sessions, profile, themes and layout.

Done (Phase 2): subjects, tasks, study timer, personal dashboard.

Done (Phase 3): two-person workspace with invite code, private-by-default sharing,
activity feed with reactions and replies, shared and personal goals, milestones,
private streak, notifications, live updates.

Done (Phase 4): career roadmaps from starter paths or from scratch, skill status, resource
links, projects, task-to-skill practice, optional read-only sharing with the partner.
15 built-in career paths as mind maps (or a list), with saved ticks, task links and
optional sharing. After updating, run `alembic upgrade head` (migration 0005).

Done (Phase 5): analytics page with focus time, subject split, 16-week consistency, planned
and finished tasks, and best study hours, for 7, 30 or 90 days. No new migration.

Done (Phase 6): notes, links and file uploads (PDF, images, Office and text files, up to
10 MB) that stay private until shared, and a chat between the two partners with read state.
Run `alembic upgrade head` for migration 0006. Uploaded files are saved in `backend/uploads`
(set `UPLOAD_DIR` to change it). Back that folder up; it is not stored in the database.

Chat upgrade, part 1: emoji, stickers, documents, images, videos (up to 25 MB), camera
photos, voice messages, typing indicator, and a profile column with shared media, docs and
links. Run `alembic upgrade head` for migration 0007. Camera and microphone work only on
localhost or https. 
Part 2 and 3: GIFs from GIPHY and one-to-one voice and video calls (WebRTC) with screen
share. No new migration. For GIFs, put `VITE_GIPHY_KEY=your-key` in `frontend/.env` and
restart `npm run dev`; without a key the GIF tab is hidden. Before going public, add the
official "Powered By GIPHY" logo. Calls use public STUN servers only; some networks will
also need a TURN relay, to be set up with deployment.

Live updates use a WebSocket held in memory, so run one server process. Vercel rewrites
do not forward WebSockets: set `VITE_WS_URL=wss://YOUR-BACKEND.onrender.com` in Vercel.

Done (Phase 7, features): weekly and monthly reports with PDF; Smart Insights (focus score,
Thompson sampling, k-means, logistic regression with a random forest comparison); Ask Trace,
a voice or text guide with a TF-IDF intent classifier and knowledge tracing quizzes.
Run `pip install -r requirements-dev.txt` again and then `alembic upgrade head` (migration 0008).

About the models:
- Focus score is a fixed formula. The knowledge tracing values are chosen by hand.
- The task model needs 60 examples (10 finished and 10 missed at least) and is used only if it
  beats guessing the usual outcome on later days. Task moves are recorded from this version on.
- Clustering needs 30 sessions of 5 minutes or more.
- Voice input uses the browser's speech recognition (Chrome or Edge). The browser may send
  audio to its maker.
- The PDF uses a Latin font, so Hindi or emoji in titles will not print correctly.

Pending:
- Launch hardening, deployment, moving uploads to Supabase Storage, TURN relay for calls,
  the GIPHY logo.

Done (Phase 8): Plan by Voice with a focus run; weekly race with a winner's treat; five
collectible cards; Our Journey levels. Run `alembic upgrade head` (migration 0009). No new
packages.

- Plan by Voice reads English, Hinglish and simple Hindi with fixed rules, not a model. Always
  check the list before saving. The running order is kept in that browser only.
- The race counts timer study after you join. Each person chooses their own target.
- Payments are not built.

Done (Phase 9): Goals and Rewards share one page; voice planning sits inside My Tasks; simpler
Settings; "Know me, know you" cards inside Our Journey; pages fill the screen down to the
footer. Run `alembic upgrade head` (migration 0010). No new packages.

- A partner's answer to a card is shown only after you answer the same card.
- The daily target is no longer asked for. The productivity score and the heatmap still
  compare with the saved value (2 hours unless changed earlier).