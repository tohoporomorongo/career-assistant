from typing import Literal

from pydantic import BaseModel, Field


class AnalyzeRequest(BaseModel):
    text: str = Field(
        min_length=1,
        pattern=r"\S",
        description="Job posting to compare with the saved resume.",
    )


class Match(BaseModel):
    score: int = Field(
        ge=0,
        le=100,
        description="How well the resume demonstrates the job requirements, from 0 to 100.",
    )
    strengths: list[str] = Field(
        description="Each item pairs a job requirement with specific supporting evidence from the resume.",
    )
    gaps: list[str] = Field(
        description="Required qualifications with missing or partial evidence. State what remains unverified.",
    )


class VacancyAnalysis(BaseModel):
    title: str = Field(description="Advertised job title. Use 'Unknown' if omitted.")
    company: str = Field(description="Hiring company named in the posting. Use 'Unknown' if omitted.")
    salary_from: int | None = Field(
        description="Advertised lower salary bound in whole currency units, or null if absent.",
    )
    salary_to: int | None = Field(
        description="Advertised upper salary bound in whole currency units, or null if absent.",
    )
    currency: str | None = Field(
        description="ISO 4217 salary currency code, such as AUD, USD or EUR. Use null if ambiguous or absent.",
    )
    format: Literal["remote", "hybrid", "on-site"] | None = Field(
        description="Work arrangement stated in the posting, or null if unclear.",
    )
    skills: list[str] = Field(
        description="Distinct mandatory technical skills from the posting. Exclude nice-to-have skills.",
    )
    match: Match = Field(
        description="Evidence-based comparison of the resume with this specific vacancy.",
    )
