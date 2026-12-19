from typing import Literal

import httpx
from pydantic import BaseModel, ConfigDict, Field, ValidationError

from ..catalog import load_vacancies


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
        jobs = load_vacancies(filters.model_dump(exclude_none=True))
    except httpx.HTTPStatusError as exc:
        if exc.response.status_code == 400:
            return {"error": "Invalid vacancy filters. Check the search arguments."}
        return {"error": "The vacancy catalog is unavailable."}
    except httpx.HTTPError:
        return {"error": "The vacancy catalog is unavailable."}
    return {"count": len(jobs), "jobs": jobs}
