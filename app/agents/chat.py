import asyncio
import json
from collections.abc import AsyncIterator

from openai import APIConnectionError, APIStatusError, AsyncOpenAI

from ..config import MAX_OUTPUT_TOKENS, MAX_RETRIES, MAX_STEPS, MODEL, TIMEOUT_SECONDS
from ..prompts import CHAT_INSTRUCTIONS
from ..schemas.chat import ChatRequest
from .tools import TOOL_DEFINITIONS, TOOL_HANDLERS

# The retry budget is shared across all steps, so disable SDK retries.
chat_client = AsyncOpenAI(max_retries=0, timeout=TIMEOUT_SECONDS)


async def run_agent(req: ChatRequest) -> AsyncIterator[str]:
    history = [message.model_dump() for message in req.messages]
    retries = 0
    for step in range(MAX_STEPS):
        final_step = step == MAX_STEPS - 1
        # Only retry opening a stream. Replaying a partial answer would duplicate text.
        while True:
            try:
                stream = await chat_client.responses.create(
                    model=MODEL,
                    instructions=CHAT_INSTRUCTIONS,
                    input=history,
                    tools=TOOL_DEFINITIONS,
                    tool_choice="none" if final_step else "auto",
                    parallel_tool_calls=False,
                    max_output_tokens=MAX_OUTPUT_TOKENS,
                    stream=True,
                )
                break
            except (APIConnectionError, APIStatusError) as exc:
                if isinstance(exc, APIStatusError):
                    if exc.status_code < 500 and exc.status_code not in (408, 409, 429):
                        raise
                if retries >= MAX_RETRIES:
                    raise
                await asyncio.sleep(0.5 * 2**retries)
                retries += 1

        async with stream as events:
            async for chunk in events:
                if chunk.type in ("response.output_text.delta", "response.refusal.delta"):
                    yield chunk.delta
                elif chunk.type == "response.completed":
                    output = chunk.response.output
                    break
                elif chunk.type in ("response.incomplete", "response.failed", "error"):
                    raise RuntimeError("The model did not complete its response.")
            else:
                raise RuntimeError("The response stream ended unexpectedly.")

        call = next((item for item in output if item.type == "function_call"), None)
        if call is None:
            return
        if final_step or call.name not in TOOL_HANDLERS:
            raise RuntimeError("Unexpected tool request.")

        result = await asyncio.to_thread(TOOL_HANDLERS[call.name], call.arguments)
        # Replay all output items, including reasoning, before the matching tool result.
        history = [*history, *output, {
            "type": "function_call_output",
            "call_id": call.call_id,
            "output": json.dumps(result, ensure_ascii=False),
        }]
