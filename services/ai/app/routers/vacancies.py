import json

from fastapi import APIRouter, Depends, HTTPException
from openai import OpenAIError
from pydantic import ValidationError

from ..dependencies import get_resume_text
from ..llm import MODEL, client
from ..prompts import ANALYSIS_INSTRUCTIONS
from ..schemas.analysis import AnalyzeRequest, VacancyAnalysis

router = APIRouter(prefix="/api/vacancies", tags=["vacancies"])


@router.post("/analyze")
def analyze_vacancy(req: AnalyzeRequest, resume: str = Depends(get_resume_text)) -> VacancyAnalysis:
    try:
        response = client.responses.parse(
            model=MODEL,
            instructions=ANALYSIS_INSTRUCTIONS,
            input=json.dumps({"vacancy": req.text, "resume": resume}, ensure_ascii=False),
            text_format=VacancyAnalysis,
            max_output_tokens=1500,
        )
    except (OpenAIError, ValidationError) as exc:
        raise HTTPException(status_code=502, detail="Vacancy analysis failed") from exc

    if response.status != "completed" or response.output_parsed is None:
        raise HTTPException(status_code=502, detail="No complete analysis returned")
    return response.output_parsed
