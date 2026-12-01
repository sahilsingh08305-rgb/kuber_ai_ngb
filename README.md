# Kuber AI — Fullstack Personal Finance & Social Ledger Suite

Kuber AI is a premium, AI-powered personal finance and social financial ledger web application. It combines automated bank statement parsing, person-to-person social lending ledgers, and an intelligent AI Money Buddy into one unified, elegant workspace.

---

## 🏗️ Architecture & Technology Stack

### Frontend (`frontend/`)
- **Framework**: React 18 with TypeScript (Strict mode enabled)
- **Bundler & Dev Server**: Vite 6
- **Styling**: Tailwind CSS with custom fintech tokens & animations
- **UI Components**: Radix UI primitives & shadcn/ui architectural design
- **Routing**: React Router v6
- **Server State & Caching**: TanStack Query (React Query v5)
- **Forms & Validation**: React Hook Form with Zod schemas
- **Data Visualizations**: Recharts (Responsive area, bar, and donut charts)
- **Icons**: Lucide React

### Backend (`backend/`)
- **API Framework**: FastAPI (Python 3.13 compatible, ASGI async)
- **Data Modeling & Validation**: Pydantic v2
- **Database ORM**: SQLAlchemy 2.0 (declarative models)
- **Database Migrations**: Alembic
- **Database Engine**: MySQL 8.0 (PyMySQL driver)
- **Authentication**: JWT (JSON Web Tokens) with BCrypt password hashing
- **Testing**: Pytest with isolated in-memory test database (19/19 tests)
- **CORS Support**: Configured for multiple frontend ports (`http://localhost:3000`, `http://localhost:3001`)

---

## 🎨 Visual Design System

Inspired by top-tier fintech aesthetics:
- **Palette**: Dark Navy (`#0F172A`), Electric & Deep Blue (`#2563EB`, `#3B82F6`), Slate Greys, Emerald Green for income/surplus, Rose for expenses/debt, Amber for dues.
- **Card System**: Rounded `2xl`/`3xl` surfaces with layered soft box shadows (`shadow-soft`, `shadow-floating`).
- **Typography**: Plus Jakarta Sans for crisp numerical legibility and modern fintech authority.
- **Micro-interactions**: Floating dashboard widgets, interactive sliders, progress meters, and status badges.

---

## 📁 Project Structure

```
c:\Users\sahil\Kuber-AI\
├── package.json                         # Root orchestrator scripts
├── backend/
│   ├── requirements.txt                 # Python dependencies
│   ├── alembic.ini                      # Alembic migration configuration
│   ├── .env.example                     # Backend environment template
│   ├── migrations/                      # Alembic schema version scripts
│   ├── tests/                           # Pytest test suite (19 tests)
│   └── app/
│       ├── main.py                      # FastAPI app entry point & CORS
│       ├── core/                        # Config, security, JWT, logging
│       ├── db/                          # SQLAlchemy session & base model
│       ├── models/                      # 15 domain relational tables
│       ├── schemas/                     # Pydantic request & response schemas
│       ├── services/                    # Business logic & calculations
│       └── api/v1/                      # API router endpoints
└── frontend/
    ├── package.json
    ├── tsconfig.json
    ├── vite.config.ts
    ├── tailwind.config.js
    ├── index.html
    ├── .env.example
    └── src/
        ├── main.tsx                     # App bootstrap & styles
        ├── App.tsx                      # Providers & router
        ├── context/                     # Design mode & authentication state
        ├── lib/                         # Helpers & formatters
        ├── types/                       # Shared domain TypeScript types
        ├── services/api/                # Modular Axios API services
        ├── hooks/                       # TanStack query hooks
        ├── components/                  # shadcn/ui & layout components
        ├── features/                    # Feature modules (Dashboard, Ledger, etc.)
        └── routes/                      # Route definitions
```

---

## 🏃 Running the Application

### 1. Database & Migrations (MySQL 8.0)
Ensure MySQL 8.0 is running locally on port 3306 with database `kuber_ai_db` and user `kuber_app`.

Configure `backend/.env` (using `backend/.env.example` as a template):
```bash
# Run database migrations to apply all 15 relational tables:
cd backend
alembic upgrade head
```

### 2. Backend API Server
```bash
# From workspace root:
npm run dev:backend

# Or directly with uvicorn:
cd backend
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```
- API Docs: `http://localhost:8000/docs`
- Alternative ReDoc: `http://localhost:8000/redoc`

### 3. Run Backend Tests
```bash
# From workspace root:
npm run test:backend

# Or directly:
cd backend
pytest -v
```

### 4. Frontend Application
```bash
# From workspace root:
npm run dev

# Or directly from frontend/:
cd frontend
npm run dev
```
The React frontend will launch on `http://localhost:3000` (or `http://localhost:3001`).

### 5. Frontend Production Build & Linting
```bash
# Type check and production bundle:
npm run build

# Run TypeScript linter:
npm run lint
```

---

## 🔌 API Architecture & FastAPI Integration

The frontend expects a FastAPI backend running at `http://localhost:8000/api/v1` (configured via `VITE_API_BASE_URL`).

### Key FastAPI Endpoints Prepared:
- `POST /auth/login`, `POST /auth/register`, `POST /auth/forgot-password`
- `GET /dashboard`
- `GET /transactions`, `POST /transactions`, `DELETE /transactions/{id}`
- `GET /ledger/contacts`, `POST /ledger/entries`, `POST /ledger/settle`
- `GET /lend-borrow`, `POST /lend-borrow`, `POST /lend-borrow/{id}/repayments`
- `POST /bank-statements/upload`, `POST /bank-statements/import`
- `POST /money-buddy/chat`
- `GET /analytics?time_range=30d`
- `GET /budgets`, `POST /budgets`
- `GET /insights`, `GET /insights/forecast`
- `GET /notifications`, `POST /notifications/{id}/read`
- `GET /settings/preferences`, `GET /settings/export`

### Design Preview Mode
When the backend server is offline, the application displays clean empty states and a **FastAPI Disconnected** alert with command instructions. Clicking **"Enable Design Preview"** (or visiting with `?preview=true`) activates isolated visual design fixtures to inspect the full fintech design and charts without requiring a running database.

