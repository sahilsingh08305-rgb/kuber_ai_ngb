from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from contextlib import asynccontextmanager

from app.core.config import settings
from app.core.logging import logger
from app.core.exceptions import (
    AppException,
    NotFoundException,
    ForbiddenException,
    FinancialValidationException,
    UnauthorizedException
)
from app.db.base import Base
from app.db.session import engine
from app.api.v1.api import api_router


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Initializing Kuber AI API backend...")
    # Safe auto-table creation on startup for SQLite development/testing
    if "sqlite" in settings.DATABASE_URL:
        try:
            Base.metadata.create_all(bind=engine)
            logger.info("Database schemas verified successfully.")
        except Exception as e:
            logger.warning(f"Note on DB schema verification on startup: {e}")
    yield
    logger.info("Shutting down Kuber AI API backend...")


app = FastAPI(
    title=settings.PROJECT_NAME,
    version="1.0.0",
    description="Kuber AI — Personal Finance and Social Financial Ledger API",
    lifespan=lifespan,
    docs_url="/docs",
    redoc_url="/redoc"
)

# CORS Middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# Exception Handlers
@app.exception_handler(NotFoundException)
async def not_found_exception_handler(request: Request, exc: NotFoundException):
    return JSONResponse(
        status_code=status.HTTP_404_NOT_FOUND,
        content={"detail": exc.detail or "Resource not found"}
    )


@app.exception_handler(ForbiddenException)
async def forbidden_exception_handler(request: Request, exc: ForbiddenException):
    return JSONResponse(
        status_code=status.HTTP_403_FORBIDDEN,
        content={"detail": exc.detail or "Permission denied"}
    )


@app.exception_handler(FinancialValidationException)
async def validation_exception_handler(request: Request, exc: FinancialValidationException):
    return JSONResponse(
        status_code=422,
        content={"detail": exc.detail or "Financial calculation validation error"}
    )


@app.exception_handler(UnauthorizedException)
async def unauthorized_exception_handler(request: Request, exc: UnauthorizedException):
    return JSONResponse(
        status_code=status.HTTP_401_UNAUTHORIZED,
        content={"detail": exc.detail or "Could not validate credentials"},
        headers={"WWW-Authenticate": "Bearer"}
    )


@app.exception_handler(AppException)
async def app_exception_handler(request: Request, exc: AppException):
    return JSONResponse(
        status_code=status.HTTP_400_BAD_REQUEST,
        content={"detail": exc.detail}
    )


# Health Check
@app.get("/health", tags=["Health"])
def health_check():
    return {
        "status": "healthy",
        "app": "Kuber AI Backend API",
        "version": "1.0.0",
        "environment": settings.ENVIRONMENT
    }


# Include V1 API Routes
app.include_router(api_router, prefix="/api/v1")

