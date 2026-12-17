import json
from collections.abc import Iterator

from fastapi import APIRouter
from fastapi.responses import StreamingResponse
from openai import OpenAIError

from ..llm import MODEL, client
from ..schemas.chat import ChatRequest

router = APIRouter(prefix="/api/chat", tags=["chat"])

INSTRUCTIONS = """You are a career assistant for software developers.
Help them find jobs in tech, analyze job postings, prepare for interviews, and write cover letters.
Respond in English. Keep your answers brief and to the point."""


def event(data: dict) -> str:
    return f"data: {json.dumps(data, ensure_ascii=False)}\n\n"


def stream_chat(req: ChatRequest) -> Iterator[str]:
    try:
        with client.responses.create(
            model=MODEL,
            instructions=INSTRUCTIONS,
            input=[message.model_dump() for message in req.messages],
            max_output_tokens=1024,
            stream=True,
        ) as stream:
            # Forward each text delta to the browser as a separate SSE event.
            for chunk in stream:
                if chunk.type in ("response.output_text.delta", "response.refusal.delta"):
                    yield event({"type": "text", "text": chunk.delta})
                elif chunk.type == "response.completed":
                    break
                elif chunk.type in ("response.incomplete", "response.failed", "error"):
                    yield event({"type": "error", "message": "The response could not be completed."})
                    break
    except OpenAIError:
        yield event({"type": "error", "message": "The OpenAI request failed."})

    yield event({"type": "done"})


@router.post("")
def chat(req: ChatRequest):
    return StreamingResponse(stream_chat(req), media_type="text/event-stream")
