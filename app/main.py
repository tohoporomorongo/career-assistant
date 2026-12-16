import json
import os
from collections.abc import Iterator
from pathlib import Path
from typing import Literal

from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.responses import StreamingResponse
from fastapi.staticfiles import StaticFiles
from openai import OpenAI, OpenAIError
from pydantic import BaseModel, Field

from .vacancies import router as vacancies_router

ROOT = Path(__file__).resolve().parent.parent
load_dotenv(ROOT / ".env")

client = OpenAI(max_retries=3)
MODEL = os.getenv("MODEL", "gpt-6.1-terra")
INSTRUCTIONS = """You are a career assistant for software developers.
Help them find jobs in tech, analyze job postings, prepare for interviews, and write cover letters.
Respond in English. Keep your answers brief and to the point."""

app = FastAPI()
app.include_router(vacancies_router)


class Message(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1)


class ChatRequest(BaseModel):
    messages: list[Message] = Field(min_length=1)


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


@app.post("/api/chat")
def chat(req: ChatRequest):
    return StreamingResponse(stream_chat(req), media_type="text/event-stream")


app.mount("/", StaticFiles(directory=ROOT / "web", html=True), name="web")
