def test_register_success(client):
    res = client.post("/api/v1/auth/register", json={
        "email": "newuser@kuber.ai",
        "password": "Password123!",
        "full_name": "New User",
        "currency": "INR"
    })
    assert res.status_code == 201
    data = res.json()
    assert "access_token" in data
    assert data["user"]["email"] == "newuser@kuber.ai"
    assert data["user"]["full_name"] == "New User"


def test_register_duplicate_email(client):
    payload = {
        "email": "dup@kuber.ai",
        "password": "Password123!",
        "full_name": "Dup User",
        "currency": "INR"
    }
    res1 = client.post("/api/v1/auth/register", json=payload)
    assert res1.status_code == 201
    res2 = client.post("/api/v1/auth/register", json=payload)
    assert res2.status_code == 400


def test_login_success(client):
    payload = {
        "email": "loginuser@kuber.ai",
        "password": "Password123!",
        "full_name": "Login User"
    }
    client.post("/api/v1/auth/register", json=payload)

    res = client.post("/api/v1/auth/login", json={
        "email": payload["email"],
        "password": payload["password"]
    })
    assert res.status_code == 200
    data = res.json()
    assert "access_token" in data
    assert data["user"]["email"] == payload["email"]


def test_login_invalid_password(client):
    res = client.post("/api/v1/auth/login", json={
        "email": "nonexistent@kuber.ai",
        "password": "WrongPassword!"
    })
    assert res.status_code == 401


def test_get_current_user_me(client, auth_headers):
    res = client.get("/api/v1/auth/me", headers=auth_headers)
    assert res.status_code == 200
    data = res.json()
    assert data["full_name"] == "Test Financer"
    assert data["email"].endswith("@kuber.ai")


def test_get_current_user_unauthorized(client):
    res = client.get("/api/v1/auth/me")
    assert res.status_code == 401


def test_swagger_authorization_scheme(client):
    """Verify OpenAPI generates HTTPBearer security scheme allowing direct Bearer token pasting in Swagger UI."""
    res = client.get("/openapi.json")
    assert res.status_code == 200
    schema = res.json()
    security_schemes = schema.get("components", {}).get("securitySchemes", {})
    assert "HTTPBearer" in security_schemes or any(
        s.get("type") == "http" and s.get("scheme") == "bearer"
        for s in security_schemes.values()
    )

