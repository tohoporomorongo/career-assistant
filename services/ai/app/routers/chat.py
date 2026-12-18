import asyncio
import json
from collections.abc import AsyncIterator

import httpx
from fastapi import APIRouter
from fastapi.responses import StreamingResponse
from openai import APITimeoutError, OpenAIError

from ..agents.chat import run_agent
from ..config import TIMEOUT_SECONDS
from ..schemas.chat import ChatRequest

router = APIRouter(prefix="/api/chat", tags=["chat"])


def event(data: dict) -> str:
    return f"data: {json.dumps(data, ensure_ascii=False)}\n\n"


async def stream_chat(req: ChatRequest) -> AsyncIterator[str]:
    try:
        async with asyncio.timeout(TIMEOUT_SECONDS):
            async for text in run_agent(req):
                yield event({"type": "text", "text": text})
    except (TimeoutError, APITimeoutError):
        yield event({"type": "error", "message": "The chat request timed out. Please try again."})
    except (OpenAIError, httpx.TransportError):
        yield event({"type": "error", "message": "The OpenAI request failed."})
    except (OSError, json.JSONDecodeError):
        yield event({"type": "error", "message": "Could not load the job catalog."})
    except RuntimeError:
        yield event({"type": "error", "message": "The response could not be completed."})
    yield event({"type": "done"})


@router.post("")
async def chat(req: ChatRequest):
    return StreamingResponse(stream_chat(req), media_type="text/event-stream")
