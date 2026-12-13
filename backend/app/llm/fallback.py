"""Walk an ordered chain of models when the one in front is out of quota or down.

Every free tier has a cap, and each vendor (on Groq, each model) counts its own.
A chain turns several small budgets into one larger one. Only quota and
availability failures fall through: a bad request or an unusable answer would
fail the same way further down, and trying it would just spend that budget too.

A provider that fails is benched for a while, so once Groq's daily quota is gone
each question does not first spend a round trip learning that again. The
bench lives in memory, which matches the single-instance deployment.
"""

from __future__ import annotations

import logging
import time
from collections.abc import Callable, Sequence

from app.llm.base import (
    Completion,
    JsonSchema,
    LLMError,
    LLMProvider,
    LLMRateLimitedError,
    LLMUnavailableError,
    Message,
    ReasoningEffort,
)

logger = logging.getLogger(__name__)

#: A quota refusal that did not say when to come back. Short enough that a
#: per-minute limit is not mistaken for a daily one for long.
DEFAULT_RATE_LIMIT_COOLDOWN_SECONDS = 300.0
#: An outage that already survived the provider's own retries.
UNAVAILABLE_COOLDOWN_SECONDS = 60.0


class FallbackProvider:
    def __init__(
        self,
        providers: Sequence[LLMProvider],
        *,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        if not providers:
            raise ValueError("FallbackProvider needs at least one provider")
        self._providers = tuple(providers)
        self._clock = clock
        # Index -> (benched until, benched for a quota rather than an outage).
        self._bench: dict[int, tuple[float, bool]] = {}

    def __repr__(self) -> str:
        return f"FallbackProvider(models={[p.model for p in self._providers]!r})"

    @property
    def model(self) -> str:
        return self._providers[0].model

    @property
    def providers(self) -> tuple[LLMProvider, ...]:
        return self._providers

    async def complete(
        self,
        messages: list[Message],
        *,
        schema: JsonSchema | None = None,
        max_tokens: int = 1024,
        temperature: float = 0.0,
        reasoning_effort: ReasoningEffort | None = None,
    ) -> Completion:
        last_error: LLMError | None = None
        for index, provider in enumerate(self._providers):
            if self._is_benched(index):
                continue
            try:
                return await provider.complete(
                    messages,
                    schema=schema,
                    max_tokens=max_tokens,
                    temperature=temperature,
                    reasoning_effort=reasoning_effort,
                )
            except (LLMRateLimitedError, LLMUnavailableError) as error:
                self._bench_after(index, error)
                last_error = error
                logger.warning(
                    "llm %s failed (%s); trying the next in the chain",
                    provider.model,
                    type(error).__name__,
                )
        raise last_error or self._everyone_benched()

    def _is_benched(self, index: int) -> bool:
        benched = self._bench.get(index)
        if benched is None:
            return False
        if self._clock() >= benched[0]:
            del self._bench[index]
            return False
        return True

    def _bench_after(self, index: int, error: LLMError) -> None:
        if isinstance(error, LLMRateLimitedError):
            wait = error.retry_after
            seconds = wait if wait is not None else DEFAULT_RATE_LIMIT_COOLDOWN_SECONDS
            self._bench[index] = (self._clock() + seconds, True)
        else:
            self._bench[index] = (self._clock() + UNAVAILABLE_COOLDOWN_SECONDS, False)

    def _everyone_benched(self) -> LLMError:
        now = self._clock()
        soonest = min(until for until, _ in self._bench.values())
        if any(is_quota for _, is_quota in self._bench.values()):
            return LLMRateLimitedError(
                "every model in the chain is out of quota", retry_after=soonest - now
            )
        return LLMUnavailableError("every model in the chain is cooling down after an outage")
