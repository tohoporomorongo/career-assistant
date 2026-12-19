from typing import Literal

import httpx
from pydantic import BaseModel, ConfigDict, Field, ValidationError

from ..catalog import load_vacancies, vacancy_card


class SearchFilters(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    title: str | None = Field(description="One literal job title fragment, e.g. Node.js or Python.")
    keyword: str | None = Field(description="One term in the posting or company name, e.g. FastAPI.")
    city: str | None
    format: Literal["remote", "hybrid", "on-site"] | None
    currency: Literal["AUD", "USD", "EUR"] | None
    period: Literal["year", "month"] | None
    salary_min: int | None = Field(ge=0, description="Lower bound in whole currency units.")
    salary_max: int | None = Field(ge=0, description="Upper bound in whole currency units.")
    starting_salary: bool = Field(
        description="True for a constraint on starting pay. False for overlap with the advertised range."
    )


def matches(job: dict, filters: SearchFilters) -> bool:
    if filters.title and filters.title.casefold() not in job["title"].casefold():
        return False
    if filters.keyword and filters.keyword.casefold() not in job["text"].casefold():
        return False
    if filters.city and filters.city.casefold() != job["city"].casefold():
        return False
    if filters.format and filters.format != job["format"]:
        return False
    if filters.currency and filters.currency != job["currency"]:
        return False

    # Compare annual amounts, keeping the advertised units for display.
    job_factor = 12 if job["salary_period"] == "month" else 1
    query_factor = 12 if filters.period == "month" else 1
    low = job["salary_from"] * job_factor
    high = low if filters.starting_salary else job["salary_to"] * job_factor
    return (
        (filters.salary_min is None or high >= filters.salary_min * query_factor)
        and (filters.salary_max is None or low <= filters.salary_max * query_factor)
    )


def search_vacancies(arguments: str) -> dict:
    """Search the local job catalog. Filters are combined with AND.
    Use null for unspecified filters. Supply a currency and pay period
    for salary bounds. No exchange rates are applied.
    """
    try:
        filters = SearchFilters.model_validate_json(arguments, strict=True)
    except ValidationError:
        return {"error": "Invalid search filters. Check the tool schema and correct the arguments."}

    low, high = filters.salary_min, filters.salary_max
    if low is not None or high is not None:
        if not filters.currency or not filters.period:
            return {"error": "Ask the user for the missing currency or pay period."}
        if low is not None and high is not None and low > high:
            return {"error": "The lower salary bound exceeds the upper bound."}

    try:
        catalog = load_vacancies(city=filters.city)
    except httpx.HTTPError:
        return {"error": "The vacancy catalog is unavailable."}
    jobs = [vacancy_card(job) for job in catalog if matches(job, filters)]
    return {"count": len(jobs), "jobs": jobs}
