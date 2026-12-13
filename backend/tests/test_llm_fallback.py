"""The fallback chain across models and vendors, and building it from settings."""

from __future__ import annotations

import logging

import pytest

from app.config import Settings
from app.llm import (
    Completion,
    FallbackProvider,
    JsonSchema,
    LLMError,
    LLMInvalidResponseError,
    LLMRateLimitedError,
    LLMUnavailableError,
    Message,
    OpenAICompatibleProvider,
    build_llm,
)
from app.llm.fallback import DEFAULT_RATE_LIMIT_COOLDOWN_SECONDS, UNAVAILABLE_COOLDOWN_SECONDS
from app.llm.profiles import PROFILES

QUESTION = [Message("user", "Who won?")]
WRITER = "postgresql://neondb_owner:pw@ep-example-1234.c-3.aws.neon.tech/neondb"
READER = "postgresql://gridmind_readonly:pw2@ep-example-1234.c-3.aws.neon.tech/neondb"


class FakeProvider:
    """Answers, or fails, from a script: one outcome per call, the last one repeating."""

    def __init__(self, model: str, *outcomes: str | Exception) -> None:
        self._model = model
        self._outcomes = list(outcomes)
        self.calls: list[dict[str, object]] = []

    @property
    def model(self) -> str:
        return self._model

    async def complete(
        self,
        messages: list[Message],
        *,
        schema: JsonSchema | None = None,
        max_tokens: int = 1024,
        temperature: float = 0.0,
        reasoning_effort: str | None = None,
    ) -> Completion:
        self.calls.append(
            {
                "schema": schema,
                "max_tokens": max_tokens,
                "temperature": temperature,
                "reasoning_effort": reasoning_effort,
            }
        )
        outcome = self._outcomes.pop(0) if len(self._outcomes) > 1 else self._outcomes[0]
        if isinstance(outcome, Exception):
            raise outcome
        return Completion(text=outcome, model=self._model)


class Clock:
    def __init__(self) -> None:
        self.now = 1000.0

    def __call__(self) -> float:
        return self.now


def chain(*providers: FakeProvider, clock: Clock | None = None) -> FallbackProvider:
    return FallbackProvider(providers, clock=clock or Clock())


class TestChain:
    async def test_first_answer_is_used_without_touching_the_rest(self) -> None:
        a, b = FakeProvider("a", "from a"), FakeProvider("b", "from b")

        completion = await chain(a, b).complete(QUESTION)

        assert completion.model == "a"
        assert b.calls == []

    @pytest.mark.parametrize(
        "failure", [LLMRateLimitedError("quota", retry_after=60), LLMUnavailableError("down")]
    )
    async def test_quota_or_outage_falls_through_with_the_same_arguments(
        self, failure: LLMError
    ) -> None:
        a, b = FakeProvider("a", failure), FakeProvider("b", "from b")
        schema = JsonSchema("x", {"type": "object"})

        completion = await chain(a, b).complete(
            QUESTION, schema=schema, max_tokens=99, temperature=0.3, reasoning_effort="low"
        )

        assert completion.model == "b"
        assert b.calls == [
            {"schema": schema, "max_tokens": 99, "temperature": 0.3, "reasoning_effort": "low"}
        ]

    async def test_walks_the_whole_chain_in_order(self) -> None:
        a = FakeProvider("a", LLMRateLimitedError("quota"))
        b = FakeProvider("b", LLMUnavailableError("down"))
        c = FakeProvider("c", "from c")

        completion = await chain(a, b, c).complete(QUESTION)

        assert completion.model == "c"
        assert (len(a.calls), len(b.calls), len(c.calls)) == (1, 1, 1)

    @pytest.mark.parametrize("failure", [LLMError("bad request"), LLMInvalidResponseError("junk")])
    async def test_request_and_answer_problems_do_not_fall_through(self, failure: LLMError) -> None:
        # The caller retries these with a corrected prompt; spending another
        # vendor's budget on the same bad request would not help.
        a, b = FakeProvider("a", failure), FakeProvider("b", "from b")

        with pytest.raises(type(failure)):
            await chain(a, b).complete(QUESTION)

        assert b.calls == []

    async def test_when_every_provider_fails_the_last_error_propagates(self) -> None:
        a = FakeProvider("a", LLMUnavailableError("down"))
        b = FakeProvider("b", LLMRateLimitedError("quota", retry_after=30))

        with pytest.raises(LLMRateLimitedError, match="quota"):
            await chain(a, b).complete(QUESTION)

    async def test_logs_which_model_took_over(self, caplog: pytest.LogCaptureFixture) -> None:
        a, b = FakeProvider("a", LLMRateLimitedError("quota")), FakeProvider("b", "from b")

        with caplog.at_level(logging.WARNING):
            await chain(a, b).complete(QUESTION)

        assert "a" in caplog.text and "b" in caplog.text

    def test_reports_the_first_model(self) -> None:
        assert chain(FakeProvider("a", "x"), FakeProvider("b", "y")).model == "a"

    def test_repr_lists_every_model(self) -> None:
        text = repr(chain(FakeProvider("a", "x"), FakeProvider("b", "y")))

        assert text == "FallbackProvider(models=['a', 'b'])"

    def test_refuses_an_empty_chain(self) -> None:
        with pytest.raises(ValueError):
            FallbackProvider([])


class TestCooldown:
    """A provider out of quota is skipped until it is likely to answer again."""

    async def test_rate_limited_provider_is_skipped_for_its_retry_after(self) -> None:
        clock = Clock()
        a = FakeProvider("a", LLMRateLimitedError("daily", retry_after=3600), "a again")
        b = FakeProvider("b", "from b")
        llm = chain(a, b, clock=clock)

        await llm.complete(QUESTION)
        clock.now += 3599
        second = await llm.complete(QUESTION)
        clock.now += 1
        third = await llm.complete(QUESTION)

        assert len(a.calls) == 2
        assert (second.model, third.model) == ("b", "a")

    async def test_rate_limit_without_retry_after_uses_the_default_cooldown(self) -> None:
        clock = Clock()
        a = FakeProvider("a", LLMRateLimitedError("quota"), "a again")
        b = FakeProvider("b", "from b")
        llm = chain(a, b, clock=clock)

        await llm.complete(QUESTION)
        clock.now += DEFAULT_RATE_LIMIT_COOLDOWN_SECONDS - 1
        assert (await llm.complete(QUESTION)).model == "b"
        clock.now += 1
        assert (await llm.complete(QUESTION)).model == "a"

    async def test_outage_cools_down_briefly(self) -> None:
        clock = Clock()
        a = FakeProvider("a", LLMUnavailableError("down"), "a again")
        b = FakeProvider("b", "from b")
        llm = chain(a, b, clock=clock)

        await llm.complete(QUESTION)
        clock.now += UNAVAILABLE_COOLDOWN_SECONDS - 1
        assert (await llm.complete(QUESTION)).model == "b"
        clock.now += 1
        assert (await llm.complete(QUESTION)).model == "a"

    async def test_a_success_does_not_extend_anyone_elses_cooldown(self) -> None:
        clock = Clock()
        a = FakeProvider("a", LLMRateLimitedError("q", retry_after=100), "a again")
        b = FakeProvider("b", "from b")
        llm = chain(a, b, clock=clock)

        await llm.complete(QUESTION)
        clock.now += 50
        await llm.complete(QUESTION)
        clock.now += 50

        assert (await llm.complete(QUESTION)).model == "a"

    async def test_all_cooling_after_a_quota_is_a_rate_limit_with_the_soonest_wait(
        self,
    ) -> None:
        clock = Clock()
        a = FakeProvider("a", LLMRateLimitedError("q", retry_after=300))
        b = FakeProvider("b", LLMRateLimitedError("q", retry_after=120))
        llm = chain(a, b, clock=clock)
        with pytest.raises(LLMRateLimitedError):
            await llm.complete(QUESTION)
        clock.now += 20

        with pytest.raises(LLMRateLimitedError) as caught:
            await llm.complete(QUESTION)

        assert caught.value.retry_after == pytest.approx(100)
        assert (len(a.calls), len(b.calls)) == (1, 1)

    async def test_all_cooling_after_outages_only_is_unavailable(self) -> None:
        llm = chain(
            FakeProvider("a", LLMUnavailableError("down")),
            FakeProvider("b", LLMUnavailableError("down")),
        )
        with pytest.raises(LLMUnavailableError):
            await llm.complete(QUESTION)

        with pytest.raises(LLMUnavailableError, match="cooling down"):
            await llm.complete(QUESTION)

    async def test_bad_answers_do_not_start_a_cooldown(self) -> None:
        a = FakeProvider("a", LLMInvalidResponseError("junk"), "a fine")
        b = FakeProvider("b", "from b")
        llm = chain(a, b)
        with pytest.raises(LLMInvalidResponseError):
            await llm.complete(QUESTION)

        assert (await llm.complete(QUESTION)).model == "a"


def settings(**overrides: object) -> Settings:
    values: dict[str, object] = {"database_url": WRITER, "database_url_readonly": READER}
    values.update(overrides)
    return Settings(_env_file=None, **values)  # type: ignore[call-arg, arg-type]


def compatible(llm: FallbackProvider) -> list[OpenAICompatibleProvider]:
    providers = list(llm.providers)
    assert all(isinstance(p, OpenAICompatibleProvider) for p in providers)
    return providers  # type: ignore[return-value]


def models_of(llm: object) -> list[str]:
    if isinstance(llm, FallbackProvider):
        return [p.model for p in llm.providers]
    assert isinstance(llm, OpenAICompatibleProvider)
    return [llm.model]


class TestBuildLlmLegacy:
    """Without LLM_CHAIN, the GROQ_* settings keep working exactly as before."""

    def test_no_key_means_no_llm(self) -> None:
        assert build_llm(settings(groq_model="m")) is None

    def test_no_model_means_no_llm(self) -> None:
        assert build_llm(settings(groq_api_key="k")) is None

    def test_key_and_model_build_one_groq_provider(self) -> None:
        llm = build_llm(settings(groq_api_key="k", groq_model="m"))

        assert isinstance(llm, OpenAICompatibleProvider)
        assert llm.profile is PROFILES["groq"]
        assert llm.model == "m"

    def test_fallback_model_makes_a_two_model_chain(self) -> None:
        llm = build_llm(settings(groq_api_key="k", groq_model="m", groq_fallback_model="f"))

        assert isinstance(llm, FallbackProvider)
        assert models_of(llm) == ["m", "f"]

    def test_fallback_identical_to_primary_is_ignored(self) -> None:
        llm = build_llm(settings(groq_api_key="k", groq_model="m", groq_fallback_model="m"))

        assert isinstance(llm, OpenAICompatibleProvider)


class TestBuildLlmChain:
    def test_chain_is_built_in_order_across_vendors(self) -> None:
        llm = build_llm(
            settings(
                llm_chain="groq:openai/gpt-oss-20b,mistral:mistral-medium-latest,"
                "openrouter:meta-llama/llama-3.3-70b-instruct:free",
                groq_api_key="g",
                mistral_api_key="m",
                openrouter_api_key="o",
            )
        )

        assert isinstance(llm, FallbackProvider)
        assert models_of(llm) == [
            "openai/gpt-oss-20b",
            "mistral-medium-latest",
            "meta-llama/llama-3.3-70b-instruct:free",
        ]
        assert [p.profile.name for p in compatible(llm)] == ["groq", "mistral", "openrouter"]

    def test_entries_without_a_key_are_skipped_with_a_warning(
        self, caplog: pytest.LogCaptureFixture
    ) -> None:
        with caplog.at_level(logging.WARNING):
            llm = build_llm(
                settings(llm_chain="cerebras:gpt-oss-120b,mistral:small", mistral_api_key="m")
            )

        assert isinstance(llm, OpenAICompatibleProvider)
        assert llm.model == "small"
        assert "CEREBRAS_API_KEY" in caplog.text

    def test_no_usable_entry_means_no_llm(self) -> None:
        assert build_llm(settings(llm_chain="gemini:gemini-2.5-flash")) is None

    def test_chain_overrides_the_legacy_groq_models(self) -> None:
        llm = build_llm(
            settings(
                llm_chain="groq:chain-model",
                groq_api_key="g",
                groq_model="legacy",
                groq_fallback_model="legacy-2",
            )
        )

        assert models_of(llm) == ["chain-model"]

    def test_groq_settings_still_apply_inside_a_chain(self) -> None:
        llm = build_llm(
            settings(
                llm_chain="groq:m",
                groq_api_key="g",
                groq_base_url="https://proxy.example/v1",
                groq_reasoning_effort="low",
            )
        )

        assert isinstance(llm, OpenAICompatibleProvider)
        assert llm.base_url == "https://proxy.example/v1"
        assert llm.reasoning_effort == "low"

    def test_reasoning_effort_default_is_only_given_to_groq(self) -> None:
        # GROQ_REASONING_EFFORT was tuned for gpt-oss on Groq; other vendors
        # keep their own default unless a caller asks per call.
        llm = build_llm(
            settings(
                llm_chain="groq:a,cerebras:b",
                groq_api_key="g",
                cerebras_api_key="c",
                groq_reasoning_effort="medium",
            )
        )

        assert isinstance(llm, FallbackProvider)
        efforts = [p.reasoning_effort for p in compatible(llm)]
        assert efforts == ["medium", None]

    def test_every_provider_name_in_config_has_a_profile(self) -> None:
        from typing import get_args

        from app.config import LlmProviderName

        assert set(get_args(LlmProviderName)) == set(PROFILES)
