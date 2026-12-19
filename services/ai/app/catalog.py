import os

import httpx


def load_vacancies(filters: dict[str, str | int | bool]) -> list[dict]:
    host = os.getenv("CAREER_API_HOST", "127.0.0.1")
    port = int(os.getenv("CAREER_API_PORT", "3000"))
    response = httpx.get(
        f"http://{host}:{port}/api/vacancies",
        params=filters,
        timeout=3,
        trust_env=False,
    )
    response.raise_for_status()
    return response.json()
