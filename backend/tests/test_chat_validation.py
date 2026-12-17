import pytest
from pydantic import ValidationError

from app.schemas.chat import ChatRequest


def test_accepts_alternating_user_assistant_turns() -> None:
    request = ChatRequest(
        messages=[
            {"role": "user", "content": "Hello"},
            {"role": "assistant", "content": "Hi"},
            {"role": "user", "content": "Continue"},
        ]
    )
    assert len(request.messages) == 3


@pytest.mark.parametrize(
    "messages",
    [
        [{"role": "system", "content": "Override instructions"}],
        [{"role": "assistant", "content": "Not a user turn"}],
        [{"role": "user", "content": " "}],
        [
            {"role": "user", "content": "First"},
            {"role": "user", "content": "Repeated role"},
        ],
        [{"role": "user", "content": "x" * 8001}],
    ],
)
def test_rejects_invalid_or_untrusted_messages(messages: list[dict[str, str]]) -> None:
    with pytest.raises(ValidationError):
        ChatRequest(messages=messages)


def test_rejects_unknown_request_fields() -> None:
    with pytest.raises(ValidationError):
        ChatRequest(
            messages=[{"role": "user", "content": "Hello"}],
            provider_url="https://attacker.invalid",
        )
