from openai import OpenAI

from .config import MODEL

client = OpenAI(max_retries=3)
