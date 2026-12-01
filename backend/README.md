# Kuber AI — Backend API & Database

Production-grade FastAPI backend for **Kuber AI**, a personal finance and social financial ledger web application.

---

## 1. Tech Stack

- **Framework**: FastAPI (Python 3.13 compatible)
- **Database Engine**: MySQL 8.0.46 (Production) / SQLite In-Memory (Automated Testing)
- **ORM**: SQLAlchemy 2.x with DeclarativeBase
- **Migrations**: Alembic
- **Validation**: Pydantic v2
- **Authentication**: JWT (HS256) with Bearer token authentication & Bcrypt password hashing
- **Testing**: Pytest with completely isolated test fixtures

---

## 2. Directory Structure

```
backend/
├── app/
│   ├── main.py                  # FastAPI application entrypoint, CORS & error handlers
│   ├── api/
│   │   ├── deps.py              # OAuth2 Bearer token dependencies (get_current_user)
│   │   └── v1/
│   │       ├── api.py           # V1 route aggregator
│   │       └── endpoints/       # Route controllers (auth, dashboard, transactions, etc.)
│   ├── core/
│   │   ├── config.py            # Pydantic BaseSettings & environment variables
│   │   ├── security.py          # Bcrypt hashing & JWT token issuance/verification
│   │   ├── logging.py           # Structured application logger
│   │   └── exceptions.py        # Domain-specific HTTP exceptions
│   ├── db/
│   │   ├── base.py              # SQLAlchemy DeclarativeBase
│   │   └── session.py           # SessionLocal & atomic get_db dependency
│   ├── models/                  # SQLAlchemy 2.x ORM models
│   ├── schemas/                 # Pydantic v2 request/response schemas
│   └── services/                # Business logic & financial calculation layer
├── migrations/                  # Alembic migration scripts
├── tests/                       # Pytest automated test suite
├── .env.example                 # Placeholder configuration template
├── alembic.ini                  # Alembic configuration
└── requirements.txt             # Backend dependencies
```

---

## 3. Database Setup & Configuration

Configure `.env` in the `backend/` directory using `.env.example` as a template:

```bash
DATABASE_URL=mysql+pymysql://kuber_app:YOUR_PASSWORD@localhost:3306/kuber_ai_db
SECRET_KEY=YOUR_SECURE_SECRET_KEY_MIN_32_CHARS
CORS_ORIGINS=http://localhost:3000,http://127.0.0.1:3000
ENVIRONMENT=development
```

### Apply Database Migrations

```bash
cd backend
alembic upgrade head
```

---

## 4. Running the Development Server

Start the FastAPI application using Uvicorn on port 8000:

```bash
cd backend
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

- **Interactive API Documentation (Swagger UI)**: [http://localhost:8000/docs](http://localhost:8000/docs)
- **Alternative ReDoc UI**: [http://localhost:8000/redoc](http://localhost:8000/redoc)
- **Health Check Endpoint**: [http://localhost:8000/health](http://localhost:8000/health)

---

## 5. Running the Automated Test Suite

Tests execute against an **isolated in-memory SQLite database** using `StaticPool`. Automated tests never touch, modify, or pollute the production or local MySQL application database.

```bash
cd backend
pytest -v
```

---

## 6. Financial Integrity Principles

1. **Exact Precision**: Currency amounts are strictly typed as `Decimal` (`Numeric(14, 2)`) across models and schemas. Floating-point arithmetic is never used for balance or transaction computations.
2. **Atomic Ledger Settlements**: Settle payments check outstanding receivables/payables. Overpayments beyond the active balance are blocked with HTTP 422.
3. **Strict Resource Ownership**: All data queries enforce `user_id == current_user.id` isolation.
4. **Read-Only AI Money Buddy**: The AI assistant has read-only access to factual financial context and cannot mutate transactions or account balances.

