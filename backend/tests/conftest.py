import os
import sys
import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool
from fastapi.testclient import TestClient

# Ensure backend package in path
current_dir = os.path.dirname(os.path.abspath(__file__))
backend_dir = os.path.abspath(os.path.join(current_dir, ".."))
if backend_dir not in sys.path:
    sys.path.insert(0, backend_dir)

os.environ["ENVIRONMENT"] = "testing"

import app.models  # Register all models before importing Base and app
from app.core.config import settings
settings.ENVIRONMENT = "testing"
from app.db.base import Base
from app.db.session import get_db
from app.main import app as fastapi_app

# Isolated SQLite in-memory test database with StaticPool
SQLALCHEMY_DATABASE_URL = "sqlite:///:memory:"

engine = create_engine(
    SQLALCHEMY_DATABASE_URL,
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
)
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


@pytest.fixture(scope="session", autouse=True)
def setup_test_db():
    Base.metadata.create_all(bind=engine)
    yield
    Base.metadata.drop_all(bind=engine)


@pytest.fixture
def db_session():
    session = TestingSessionLocal()
    try:
        yield session
    finally:
        session.close()


@pytest.fixture
def client(db_session):
    def override_get_db():
        try:
            yield db_session
        finally:
            pass

    fastapi_app.dependency_overrides[get_db] = override_get_db
    with TestClient(fastapi_app) as test_client:
        yield test_client
    fastapi_app.dependency_overrides.clear()


@pytest.fixture
def auth_headers(client):
    import uuid
    unique_email = f"user_{uuid.uuid4().hex[:8]}@kuber.ai"
    user_data = {
        "email": unique_email,
        "password": "SecurePassword123!",
        "full_name": "Test Financer",
        "currency": "INR"
    }
    res = client.post("/api/v1/auth/register", json=user_data)
    token = res.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}
