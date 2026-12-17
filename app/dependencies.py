from fastapi import HTTPException

from .config import DATA_DIR

RESUME_FILE = DATA_DIR / "resume.md"


def get_resume_text() -> str:
    try:
        return RESUME_FILE.read_text(encoding="utf-8")
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail="Resume not found") from exc
