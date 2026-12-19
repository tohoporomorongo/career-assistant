import asyncio
import json
import os
import unittest
from unittest.mock import patch

import httpx
from fastapi.testclient import TestClient
from openai import AsyncOpenAI

from app.agents.search import search_vacancies

with patch.dict(os.environ, OPENAI_API_KEY="test-only"):
    from app.main import app
    from app.agents.chat import chat_client


def filters(**overrides):
    values = dict(title="Node.js", keyword=None, city=None, format="remote",
                  currency="AUD", period="year", salary_min=130000,
                  salary_max=None, starting_salary=True)
    return json.dumps({**values, **overrides})


class CatalogTestCase(unittest.TestCase):
    def setUp(self):
        self.cards = [{"id": 8, "title": "Node.js Developer"}, {"id": 18, "title": "Node.js Engineer"}]
        self.catalog = self.enterContext(patch("app.agents.search.load_vacancies", return_value=self.cards))


class SearchTests(CatalogTestCase):
    def test_forwards_non_null_filters_and_returns_cards(self):
        args = filters(city="Sydney", keyword="Express", salary_min=0,
                       salary_max=150000, starting_salary=False)
        self.assertEqual(search_vacancies(args), {"count": 2, "jobs": self.cards})
        self.catalog.assert_called_once_with(json.loads(args))

    def test_unspecified_filters_are_omitted(self):
        search_vacancies(filters())
        params = self.catalog.call_args.args[0]
        self.assertNotIn("city", params)
        self.assertNotIn("keyword", params)
        self.assertNotIn("salary_max", params)

    def test_rejected_query_is_reported_to_agent(self):
        response = httpx.Response(400, request=httpx.Request("GET", "http://localhost"))
        self.catalog.side_effect = httpx.HTTPStatusError("Bad request", request=response.request, response=response)
        self.assertIn("Invalid", search_vacancies(filters())["error"])

    def test_invalid_filters(self):
        for args in (filters(currency=None), filters(period=None), filters(salary_max=100), "{"):
            self.assertIn("error", search_vacancies(args))


class AgentTests(CatalogTestCase):
    def simulate(self, searches, failures=None):
        requests = []
        failures = failures or {}

        def respond(request):
            requests.append(json.loads(request.content))
            attempt = len(requests)
            if attempt in failures:
                return httpx.Response(failures[attempt], json={"error": {"message": "Test error"}})
            step = attempt - sum(i < attempt for i in failures)
            events = []
            output = []
            if step <= searches:
                output.append(dict(type="function_call", name="search_vacancies",
                                   call_id=f"call_{step}", arguments=filters()))
            else:
                events.append(dict(type="response.output_text.delta", delta="Found 2 jobs."))
            events.append(dict(type="response.completed", response=dict(output=output)))
            body = "".join(f"data: {json.dumps(event)}\n\n" for event in events)
            return httpx.Response(200, headers={"content-type": "text/event-stream"}, text=body)

        fake = AsyncOpenAI(
            api_key="test-only", max_retries=0,
            http_client=httpx.AsyncClient(transport=httpx.MockTransport(respond)),
        )
        with TestClient(app) as api:
            with patch("app.agents.chat.chat_client", fake):
                response = api.post("/api/chat", json={"messages": [
                    {"role": "user", "content": "Remote Node.js jobs from AUD 130k/year"}
                ]})
        events = [json.loads(line[6:]) for line in response.iter_lines() if line]
        return requests, events

    def test_tool_result_reaches_model(self):
        requests, events = self.simulate(1)
        self.assertEqual(len(requests), 2)
        self.assertFalse(requests[0]["parallel_tool_calls"])
        self.assertEqual(requests[0]["max_output_tokens"], 1024)
        tool = requests[0]["tools"][0]
        self.assertEqual(tool["name"], search_vacancies.__name__)
        self.assertTrue(tool["description"])
        self.assertIn("salary_min", tool["parameters"]["properties"])
        call, result = requests[1]["input"][-2:]
        self.assertEqual(result["type"], "function_call_output")
        self.assertEqual(result["call_id"], call["call_id"])
        self.assertEqual(json.loads(result["output"])["count"], 2)
        self.assertEqual(events, [{"type": "text", "text": "Found 2 jobs."}, {"type": "done"}])

    def test_last_step_is_reserved_for_answer(self):
        requests, events = self.simulate(4)
        self.assertEqual(len(requests), 5)
        self.assertEqual(requests[-1]["tool_choice"], "none")
        self.assertEqual(events[0]["type"], "text")
        self.assertEqual(chat_client.max_retries, 0)

    def test_unexpected_fifth_tool_call_stops(self):
        requests, events = self.simulate(5)
        self.assertEqual(len(requests), 5)
        self.assertEqual([event["type"] for event in events], ["error", "done"])

    def test_retry_budget_is_shared_across_steps(self):
        requests, events = self.simulate(1, {1: 429, 3: 503, 4: 503})
        self.assertEqual(len(requests), 4)
        self.assertEqual([e["type"] for e in events], ["error", "done"])

    def test_permanent_failure_is_not_retried(self):
        requests, events = self.simulate(0, {1: 401})
        self.assertEqual(len(requests), 1)
        self.assertEqual(events[0]["type"], "error")

    def test_timeout_during_stream_does_not_repeat_partial_text(self):
        async def stalled_stream():
            yield "First fragment"
            await asyncio.sleep(2)

        with patch("app.routers.chat.TIMEOUT_SECONDS", 0.05), TestClient(app) as api:
            with patch("app.routers.chat.run_agent", return_value=stalled_stream()) as run:
                response = api.post("/api/chat", json={"messages": [{"role": "user", "content": "Hi"}]})
        events = [json.loads(line[6:]) for line in response.iter_lines() if line]
        self.assertEqual([e["type"] for e in events], ["text", "error", "done"])
        self.assertIn("timed out", events[1]["message"])
        run.assert_called_once()
