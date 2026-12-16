import json
from pathlib import Path

from fastapi import APIRouter, HTTPException

router = APIRouter(prefix="/api/vacancies", tags=["vacancies"])
VACANCIES_FILE = Path(__file__).resolve().parent.parent / "data" / "vacancies.json"
CURRENCY_SYMBOLS = {"AUD": "A$", "USD": "US$", "EUR": "€"}


def load_vacancies() -> list[dict]:
    return json.loads(VACANCIES_FILE.read_text(encoding="utf-8"))


def format_salary(vacancy: dict) -> str:
    currency = vacancy["currency"]
    symbol = CURRENCY_SYMBOLS.get(currency, f"{currency} ")
    return f"{symbol}{vacancy['salary_from']:,}–{vacancy['salary_to']:,}/{vacancy['salary_period']}"


@router.get("")
def get_vacancies():
    return [
        {
            "id": v["id"],
            "title": v["title"],
            "company": v["company"],
            "city": v["city"],
            "format": v["format"],
            "salary": format_salary(v),
        }
        for v in load_vacancies()
    ]


@router.get("/{vacancy_id}")
def get_vacancy(vacancy_id: int):
    for vacancy in load_vacancies():
        if vacancy["id"] == vacancy_id:
            return vacancy
    raise HTTPException(status_code=404, detail="Vacancy not found")
