from fastapi import FastAPI

from .routers import chat, vacancies

app = FastAPI(title="Career Assistant AI")
app.include_router(chat.router)
app.include_router(vacancies.router)


@app.get("/health")
def health():
    return {"status": "ok"}
