import os
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from database import init_db
from routes.auth_routes import router as auth_router
from routes.evaluation_routes import router as eval_router
from routes.validation_routes import router as validation_router
from routes.chat_routes import router as chat_router

app = FastAPI(
    title="UXAudit — Intelligent Automated UI/UX Evaluation & Design Improvement",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

UPLOAD_DIR = os.path.join(os.path.dirname(__file__), "uploads")
os.makedirs(UPLOAD_DIR, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=UPLOAD_DIR), name="uploads")


@app.on_event("startup")
def on_startup():
    init_db()


@app.get("/api/health")
def health():
    return {"status": "ok", "service": "UXAudit FYP 2026"}


app.include_router(auth_router)
app.include_router(eval_router)
app.include_router(validation_router)
app.include_router(chat_router)
