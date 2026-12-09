# The Lost & Found Detective

A full-stack campus lost-and-found MVP with JWT authentication, FastAPI APIs, SQLite local fallback, React dashboard, image uploads, heuristic matching, ownership verification, notifications, recovery requests and agent activity logging.

## Run locally

Run the backend and frontend in separate terminals. First terminal:

```powershell
python -m pip install -r backend/requirements.txt
python -m uvicorn backend.main:app --reload --port 8000
```

In another terminal:

```powershell
python backend/seed_demo.py
cd frontend
npm install
npm run dev
```

Open the Vite URL (normally `http://localhost:5173`).

Demo admin login: `admin@campus.edu` / `campus123` (provisioned by the seed script).

## Environment

Copy `backend/.env.example` to `backend/.env` and set `JWT_SECRET`. The local MVP uses SQLite for a self-contained database. MongoDB, CLIP/OpenCV embeddings and LangGraph can be added as production integrations through the environment and service layers.

## Repository

Keep this repository public and with one branch. Do not commit `.env`, databases, uploads or `node_modules`.
