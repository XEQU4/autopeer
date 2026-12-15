from fastapi.testclient import TestClient
from test_accounts import ORIGIN, register, save_profile
from test_accounts import application as application
from test_accounts import client as client

from app.main import create_app

NEW_ROLES = (
    "fullstack_intern",
    "mobile_developer_intern",
    "devops_intern",
    "data_engineer_intern",
    "ui_ux_designer_intern",
    "business_analyst_intern",
)
PROFILE = "/api/me/profile"


def test_expanded_roles_persist_and_existing_profile_keeps_its_roles(client, application):
    account = register(client).json()
    assert save_profile(client).status_code == 200

    # A previously stored value must survive an unrelated partial update.
    assert client.patch(PROFILE, json={"city": "almaty"}).status_code == 200
    assert client.get(PROFILE).json()["target_roles"] == ["backend_intern"]

    for role in NEW_ROLES:
        response = client.patch(PROFILE, json={"target_roles": [role]})
        assert response.status_code == 200
        assert response.json()["target_roles"] == [role]

    mixed = ["backend_intern", "devops_intern", "ui_ux_designer_intern"]
    saved = client.patch(PROFILE, json={"target_roles": mixed})
    assert saved.status_code == 200
    assert saved.json()["target_roles"] == mixed
    before = client.get(PROFILE).json()
    for invalid in (
        ["devops_intern", "devops_intern"],
        [*mixed, "fullstack_intern"],
        ["not_a_real_role"],
        [],
    ):
        assert client.patch(PROFILE, json={"target_roles": invalid}).status_code == 422
        assert client.get(PROFILE).json() == before

    restarted = create_app(application.state.settings)
    with TestClient(restarted, headers={**ORIGIN, "X-Expected-User-ID": account["id"]},
                    cookies=client.cookies) as other:
        assert other.get(PROFILE).json() == before
        assert other.get("/api/auth/me").json()["profile"] == before
