"""LLM access for the agent. Everything outside this package uses `LLMProvider`."""

from __future__ import annotations

import logging

from app.config import LlmChainEntry, Settings
from app.llm.base import (
    Completion,
    JsonSchema,
    LLMError,
    LLMInvalidResponseError,
    LLMProvider,
    LLMRateLimitedError,
    LLMUnavailableError,
    Message,
    ReasoningEffort,
    Usage,
)
from app.llm.fallback import FallbackProvider
from app.llm.openai_compatible import OpenAICompatibleProvider
from app.llm.profiles import PROFILES, ProviderProfile

logger = logging.getLogger(__name__)

__all__ = [
    "PROFILES",
    "Completion",
    "FallbackProvider",
    "JsonSchema",
    "LLMError",
    "LLMInvalidResponseError",
    "LLMProvider",
    "LLMRateLimitedError",
    "LLMUnavailableError",
    "Message",
    "OpenAICompatibleProvider",
    "ProviderProfile",
    "ReasoningEffort",
    "Usage",
    "build_llm",
]


def _chain_entries(settings: Settings) -> list[LlmChainEntry]:
    """LLM_CHAIN, or the older GROQ_MODEL + GROQ_FALLBACK_MODEL pair."""
    if settings.llm_chain:
        return settings.llm_chain
    models = [settings.groq_model, settings.groq_fallback_model]
    entries: list[LlmChainEntry] = []
    for model in models:
        entry = LlmChainEntry("groq", model) if model else None
        if entry is not None and entry not in entries:
            entries.append(entry)
    return entries


def _build_one(settings: Settings, entry: LlmChainEntry) -> OpenAICompatibleProvider | None:
    profile = PROFILES[entry.provider]
    api_key = settings.api_key_for(entry.provider)
    if api_key is None:
        logger.warning(
            "LLM_CHAIN entry %s:%s skipped: no %s configured",
            entry.provider,
            entry.model,
            profile.key_variable,
        )
        return None
    is_groq = entry.provider == "groq"
    return OpenAICompatibleProvider(
        profile,
        api_key,
        entry.model,
        base_url=settings.groq_base_url if is_groq else None,
        # Tuned for gpt-oss on Groq; other vendors keep their own default.
        reasoning_effort=settings.groq_reasoning_effort if is_groq else None,
        timeout_seconds=settings.llm_timeout_seconds,
    )


def build_llm(settings: Settings) -> LLMProvider | None:
    """The configured provider or chain, or None when no LLM is configured.

    None is a normal state, not an error: the race, standings and ingestion
    endpoints work without an LLM, and only chat needs one.
    """
    providers = [
        provider
        for entry in _chain_entries(settings)
        if (provider := _build_one(settings, entry)) is not None
    ]
    if not providers:
        logger.warning("no usable LLM configured (LLM_CHAIN or GROQ_*); chat is disabled")
        return None
    if len(providers) == 1:
        return providers[0]
    return FallbackProvider(providers)
