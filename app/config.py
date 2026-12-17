import os
from pathlib import Path

from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"

load_dotenv(ROOT / ".env")

MODEL = os.getenv("MODEL", "gpt-6.1-terra")

# Per chat message, including the final answer.
MAX_STEPS = 5
MAX_OUTPUT_TOKENS = 1024
MAX_RETRIES = 2
TIMEOUT_SECONDS = 30
