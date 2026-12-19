import os

import httpx

CURRENCY_SYMBOLS = {"AUD": "A$", "USD": "US$", "EUR": "€"}


def load_vacancies(city: str | None = None) -> list[dict]:
    port = int(os.getenv("CAREER_API_PORT", "3000"))
    response = httpx.get(
        f"http://127.0.0.1:{port}/internal/vacancies",
        params={"city": city} if city else {},
        timeout=3,
        trust_env=False,
    )
    response.raise_for_status()
    return response.json()


def format_salary(vacancy: dict) -> str:
    currency = vacancy["currency"]
    symbol = CURRENCY_SYMBOLS.get(currency, f"{currency} ")
    return f"{symbol}{vacancy['salary_from']:,}–{vacancy['salary_to']:,}/{vacancy['salary_period']}"


def vacancy_card(vacancy: dict) -> dict:
    return {
        "id": vacancy["id"],
        "title": vacancy["title"],
        "company": vacancy["company"],
        "city": vacancy["city"],
        "format": vacancy["format"],
        "salary": format_salary(vacancy),
    }
