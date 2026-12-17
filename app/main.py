from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles

from .config import ROOT
from .routers import chat, resume, vacancies

app = FastAPI()

app.include_router(chat.router)
app.include_router(resume.router)
app.include_router(vacancies.router)

app.mount("/", StaticFiles(directory=ROOT / "web", html=True), name="web")
