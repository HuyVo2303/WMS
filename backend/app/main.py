import os
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.routers import reports, setup, transactions

app = FastAPI(
    title="Kalotoys Raw Material WMS API",
    version="1.0.0",
    description="REST API for raw material inventory tracking, atomic stock movements, and reporting.",
)

origins = os.getenv("ALLOWED_ORIGINS", "http://localhost:5173").split(",")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in origins if o.strip()],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(setup.router)
app.include_router(transactions.router)
app.include_router(reports.router)


@app.get("/", tags=["Health"])
def health_check():
    return {"status": "ok", "service": "Kalotoys WMS API"}