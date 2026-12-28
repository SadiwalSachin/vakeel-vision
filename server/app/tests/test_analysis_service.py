from types import SimpleNamespace

import httpx
import pytest

from app.db.session import engine
from app.services import analysis_service

CHUNKS = [
    {"chunk": SimpleNamespace(page_number=1, chunk_index=0, text="Fee: INR 45,000")}
]


def fake_model(monkeypatch, failing):
    """Replace Gemini; models named in `failing` time out."""
    calls = []

    class FakeModel:
        def __init__(self, model, **options):
            self.model = model
            assert options["timeout"] <= 30

        def invoke(self, prompt):
            calls.append(self.model)
            if self.model in failing:
                raise httpx.ReadTimeout("too slow")
            return SimpleNamespace(content=f"answer from {self.model}")

    monkeypatch.setattr(analysis_service, "ChatGoogleGenerativeAI", FakeModel)
    monkeypatch.delenv("GEMINI_CHAT_MODEL", raising=False)
    monkeypatch.delenv("GEMINI_FALLBACK_MODEL", raising=False)
    return calls


MAIN = analysis_service.DEFAULT_CHAT_MODEL
FALLBACK = analysis_service.DEFAULT_FALLBACK_MODEL


def test_uses_only_the_main_model_when_it_works(monkeypatch):
    calls = fake_model(monkeypatch, failing=[])
    assert analysis_service.generate_answer("Fee?", CHUNKS) == f"answer from {MAIN}"
    assert calls == [MAIN]


def test_falls_back_when_the_main_model_times_out(monkeypatch):
    calls = fake_model(monkeypatch, failing=[MAIN])
    assert analysis_service.generate_answer("Fee?", CHUNKS) == f"answer from {FALLBACK}"
    assert calls == [MAIN, FALLBACK]


def test_raises_a_handled_error_when_both_models_fail(monkeypatch):
    fake_model(monkeypatch, failing=[MAIN, FALLBACK])
    with pytest.raises(analysis_service.AI_SERVICE_ERRORS):
        analysis_service.generate_answer("Fee?", CHUNKS)


def test_database_connections_are_checked_before_reuse():
    assert engine.pool._pre_ping is True
