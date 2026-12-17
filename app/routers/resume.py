from fastapi import APIRouter, Depends

from ..dependencies import get_resume_text

router = APIRouter(prefix="/api/resume", tags=["resume"])


@router.get("")
def get_resume(text: str = Depends(get_resume_text)):
    return {"text": text}
