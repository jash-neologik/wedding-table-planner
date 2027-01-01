# Wedding Table Planner

A small web app for planning the reception: add guests grouped by family, lay out the room (tables, dance floor, DJ booth, bar, stage and so on) and drag guests onto seats.

Tables come in three shapes: round (10 seats), long (16 seats) and sweetheart (2 seats). Seat counts can be changed per table.

The plan is drawn to scale. One plan unit is 1 cm, grid squares are 1 m, and a 10 seater round is drawn at about 1.7 m across with chairs around it.

## Venue

The venue (Brooklands Suite, Wolverhampton) does not publish its hall dimensions. The default room is an estimate worked back from the venue's own description: 42 round tables four across (about 4.5 m between rows) plus two 16 seater long tables beside the dance floor, an entrance in the middle of one end wall, a 1.5 m walkway from the entrance to the halfway point, the dance floor and DJ booth in the middle of the hall, and the bar in the corner by the entrance. At 3 m per table that gives roughly 65 m by 15 m (about 975 square metres). Change Length and Width in the right hand panel once the venue confirms the real figures; everything else stays where it is.

## Stack

* Backend: Python, FastAPI, SQLAlchemy, SQLite (`backend/`)
* Frontend: Node, Vite, React, TypeScript, react-konva for the floor plan, Zustand for state (`frontend/`)

## Run it

Backend (first time: create the venv and install):

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\pip install -r requirements.txt
.\.venv\Scripts\python -m uvicorn app.main:app --reload --port 8000
```

Frontend (first time: `npm install`):

```powershell
cd frontend
npm install
npm run dev
```

Open http://localhost:5173. The Vite dev server proxies `/api` to the backend on port 8000. The database is created automatically at `backend/planner.db`.

Click **Reset layout** in the top bar to lay the room out as the Brooklands plan. Guests are kept but unseated.

## Using it

* **Guests** (left): add families, add guests one at a time or paste a list. Drag a guest onto a seat on the plan, or click a guest and then click a seat. Click a seated guest on the plan to pick them up and move them.
* **Floor plan** (centre): add tables and room features from the top bar, drag them into place. Scroll to zoom, drag the background to pan. `R` rotates the selected item (`Shift+R` the other way), `Delete` removes it, `Escape` clears the selection.
* **Inspector** (right): edit the selected table or feature, see and change who is in each seat, or edit the room size and see a summary when nothing is selected.
* **Export PNG** downloads the plan as an image.

## API

The API is documented at http://127.0.0.1:8000/docs while the backend is running. `GET /api/plan` returns everything; the rest is plain CRUD plus `PUT /api/guests/{id}/seat` which swaps occupants when a seat is already taken.
