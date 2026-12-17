import json

from .config import DATA_DIR

VACANCIES_FILE = DATA_DIR / "vacancies.json"
CURRENCY_SYMBOLS = {"AUD": "A$", "USD": "US$", "EUR": "€"}


def load_vacancies() -> list[dict]:
    return json.loads(VACANCIES_FILE.read_text(encoding="utf-8"))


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
