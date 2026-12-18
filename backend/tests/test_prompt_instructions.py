from app.providers.openrouter import SYSTEM_INSTRUCTIONS


def test_system_instructions_require_precise_clarification() -> None:
    assert "ask one direct clarification question" in SYSTEM_INSTRUCTIONS
    assert "Do not silently invent missing values" in SYSTEM_INSTRUCTIONS
    assert "Do not overwhelm the user with a list of speculative interpretations" in SYSTEM_INSTRUCTIONS


def test_system_instructions_preserve_explanations_without_chain_of_thought() -> None:
    assert "provide a concise rationale" in SYSTEM_INSTRUCTIONS
    assert "Do not reveal hidden chain-of-thought" in SYSTEM_INSTRUCTIONS
    assert "A clear explanation of the answer is still required" in SYSTEM_INSTRUCTIONS


def test_system_instructions_cover_incomplete_math() -> None:
    assert "a quotient requires a dividend and a non-zero divisor" in SYSTEM_INSTRUCTIONS
    assert "Check arithmetic and units" in SYSTEM_INSTRUCTIONS



def test_incomplete_quotient_must_not_trigger_guessed_interpretations() -> None:
    assert "do not assume another number in the same sentence is the divisor" in SYSTEM_INSTRUCTIONS
    assert "What number should N be divided by?" in SYSTEM_INSTRUCTIONS



def test_provider_uses_a_pinned_free_chat_model_by_default(monkeypatch) -> None:
    from app.providers.openrouter import OpenRouterProvider

    monkeypatch.delenv("SILENT_MODEL_ID", raising=False)
    provider = OpenRouterProvider()
    assert provider.model == "openai/gpt-oss-20b:free"

def test_system_instructions_identify_silent_ai_creator_and_owner() -> None:
    assert "creator and owner of the SILENT AI application is Azubuike Victor Obinna" in SYSTEM_INSTRUCTIONS
    assert "model provider supply AI capabilities; they are not the creator or owner" in SYSTEM_INSTRUCTIONS
    assert "Never invent another creator, owner, company or operator" in SYSTEM_INSTRUCTIONS
    assert "do not attribute SILENT AI to Recursive Superintelligence" in SYSTEM_INSTRUCTIONS
