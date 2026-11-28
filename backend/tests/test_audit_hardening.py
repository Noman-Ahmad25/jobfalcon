from __future__ import annotations

import asyncio
from fastapi.testclient import TestClient

from app.db.seed import build_seed_candidates, build_seed_opportunities, seed_demo_data
from app.main import app
from app.modules.discovery.connectors.mcp.client import MCPClient
from app.modules.eligibility.engine import evaluate_eligibility
from app.schemas.discovery import ConnectorStatus


def test_indian_fresher_demo_profile_and_opportunities_seeded() -> None:
    """Verifies Indian B.Tech CSE fresher profile and Indian opportunities are seeded and eligible."""
    candidates = {c.user_id: c for c in build_seed_candidates()}
    assert "aarav-sharma-fresher" in candidates
    aarav = candidates["aarav-sharma-fresher"]
    assert aarav.eligibility_constraints.authorized_country_codes == ["IN"]
    assert aarav.eligibility_constraints.is_currently_enrolled_student is True

    opps = {o.opportunity_id: o for o in build_seed_opportunities()}
    assert "opp-in-sde1-blr" in opps
    assert "opp-in-backend-intern-hyd" in opps
    assert "opp-in-fullstack-pune" in opps

    for opp_id in ("opp-in-sde1-blr", "opp-in-backend-intern-hyd", "opp-in-fullstack-pune"):
        res = evaluate_eligibility(aarav, opps[opp_id])
        assert res.is_eligible is True, f"Expected Aarav eligible for {opp_id}, got {res.disqualification_reasons}"

    seed_demo_data()
    client = TestClient(app)
    resp = client.get("/api/v1/profile/aarav-sharma-fresher")
    assert resp.status_code == 200
    assert resp.json()["display_name"] == "Aarav Sharma"


def test_actions_and_memory_missing_fk_return_404_instead_of_500() -> None:
    """Verifies recording actions or memories for non-existent entities returns clean 404."""
    client = TestClient(app)

    act_resp = client.post(
        "/api/v1/actions/opportunities/non-existent-opp-999",
        json={"user_id": "non-existent-user-999", "action_type": "SAVED"},
    )
    assert act_resp.status_code == 404

    mem_resp = client.post(
        "/api/v1/memory/candidate/non-existent-user-999",
        json={"memory_type": "CAREER_GOAL", "statement": "Become a backend engineer."},
    )
    assert mem_resp.status_code == 404


def test_mcp_client_resolves_and_connects_on_windows() -> None:
    """Verifies MCPClient resolves mcp-jobspy binary in venv and completes handshake."""
    client = MCPClient(timeout_seconds=10.0)
    cmd, _ = client.resolve_launch_parameters()
    assert cmd is not None
    health = asyncio.run(client.check_health())
    assert health.status == ConnectorStatus.CONNECTED
