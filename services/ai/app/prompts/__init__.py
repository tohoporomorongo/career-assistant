from pathlib import Path

_PROMPTS_DIR = Path(__file__).resolve().parent

CHAT_INSTRUCTIONS = (_PROMPTS_DIR / "chat.md").read_text(encoding="utf-8")
ANALYSIS_INSTRUCTIONS = (_PROMPTS_DIR / "analysis.md").read_text(encoding="utf-8")
