from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.routers import setup, transactions
from app.routers import reports, setup, transactions

app = FastAPI(
    title="Kalotoys Raw Material WMS API",
    version="1.0.0",
    description="REST API for raw material inventory tracking, atomic stock movements, and reporting.",
)

# Allow React (Vite) frontend to call this API locally
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(setup.router)
app.include_router(transactions.router)


@app.get("/", tags=["Health"])
def health_check():
    return {"status": "ok", "service": "Kalotoys WMS API"}

app.include_router(reports.router)