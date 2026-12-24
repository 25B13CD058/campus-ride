import logging
from contextlib import asynccontextmanager
from pathlib import Path
from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.config import APP_NAME, APP_VERSION, CORS_ORIGINS, DEMO_MODE, ENVIRONMENT, UNIVERSITY_NAME
from app.database import Base, SessionLocal, engine
from app.routers import auth, common, driver, management, orchestration, student, supervisor
from app.seed import seed_database
from app.services.rate_limiter import RateLimitMiddleware
from app.services.ws_manager import fleet_ws

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    Base.metadata.create_all(bind=engine)
    if DEMO_MODE:
        db = SessionLocal()
        try:
            logger.info("DEMO_MODE enabled (%s): running idempotent demo seeders.", ENVIRONMENT)
            seed_database(db)
            # seed_orchestration_if_empty() only creates demo RoadDisruption/RouteRecommendation rows;
            # default scoring weights fall back gracefully via get_scoring_weights().
            orchestration.seed_orchestration_if_empty(db)
        finally:
            db.close()
    else:
        logger.info("DEMO_MODE disabled (%s): skipping demo database seeding.", ENVIRONMENT)
    yield


app = FastAPI(
    title=f"{UNIVERSITY_NAME} — {APP_NAME}",
    version=APP_VERSION,
    description="Intelligent Campus Mobility & Fleet Management System API",
    lifespan=lifespan,
)

app.add_middleware(RateLimitMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(common.router)
app.include_router(auth.router)
app.include_router(student.router)
app.include_router(driver.router)
app.include_router(supervisor.router)
app.include_router(orchestration.router)
app.include_router(management.router)


@app.websocket("/ws/fleet")
async def fleet_websocket(websocket: WebSocket):
    await fleet_ws.connect(websocket)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        fleet_ws.disconnect(websocket)


FRONTEND_DIST = Path(__file__).resolve().parent.parent.parent / "frontend" / "dist"
if FRONTEND_DIST.exists():
    assets_dir = FRONTEND_DIST / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    def serve_spa(full_path: str):
        if full_path.startswith("api/"):
            raise HTTPException(status_code=404, detail="API endpoint not found.")
        candidate = FRONTEND_DIST / full_path
        if full_path and candidate.is_file():
            return FileResponse(candidate)
        return FileResponse(FRONTEND_DIST / "index.html")
