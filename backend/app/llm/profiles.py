"""What differs between the OpenAI-compatible vendors we can fall back to.

They all take the same chat-completions request, but not quite: the name of
the token cap, whether `reasoning_effort` is accepted (an unknown parameter is
a 400 on some, not a no-op), which status codes mean "try again", and any
vendor-only field. Everything else lives in openai_compatible.py, once.

Endpoints and quirks were checked in September 2026. Free tiers change often;
the live smoke test in the migration plan is the real check.
"""

from __future__ import annotations

from collections.abc import Mapping
from dataclasses import dataclass, field
from types import MappingProxyType
from typing import Any

from app.config import DEFAULT_GROQ_BASE_URL, LlmProviderName

#: Retried everywhere: the vendor failed, not the request.
SERVER_ERRORS = frozenset({500, 502, 503, 504})


@dataclass(frozen=True, slots=True)
class ProviderProfile:
    name: LlmProviderName
    base_url: str
    #: The environment variable holding its key, for log messages.
    key_variable: str
    max_tokens_field: str = "max_completion_tokens"
    supports_reasoning_effort: bool = False
    retryable: frozenset[int] = SERVER_ERRORS
    #: Sent with every request that carries a JSON schema.
    schema_extras: Mapping[str, Any] = field(default_factory=lambda: MappingProxyType({}))


PROFILES: Mapping[LlmProviderName, ProviderProfile] = MappingProxyType(
    {
        "groq": ProviderProfile(
            name="groq",
            base_url=DEFAULT_GROQ_BASE_URL,
            key_variable="GROQ_API_KEY",
            supports_reasoning_effort=True,
            # 498 is Groq's "capacity exceeded"; it behaves like a 503.
            retryable=SERVER_ERRORS | {498},
        ),
        "cerebras": ProviderProfile(
            name="cerebras",
            base_url="https://api.cerebras.ai/v1",
            key_variable="CEREBRAS_API_KEY",
            supports_reasoning_effort=True,
        ),
        "mistral": ProviderProfile(
            name="mistral",
            base_url="https://api.mistral.ai/v1",
            key_variable="MISTRAL_API_KEY",
            max_tokens_field="max_tokens",
        ),
        "gemini": ProviderProfile(
            name="gemini",
            base_url="https://generativelanguage.googleapis.com/v1beta/openai",
            key_variable="GEMINI_API_KEY",
            max_tokens_field="max_tokens",
            # Mapped onto Gemini's thinking budget.
            supports_reasoning_effort=True,
        ),
        "openrouter": ProviderProfile(
            name="openrouter",
            base_url="https://openrouter.ai/api/v1",
            key_variable="OPENROUTER_API_KEY",
            max_tokens_field="max_tokens",
            # OpenRouter routes each model to one of several hosts, and some
            # ignore response_format. This restricts it to hosts that honour it.
            schema_extras=MappingProxyType({"provider": {"require_parameters": True}}),
        ),
    }
)
