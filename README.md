# Career Assistant

Career Assistant helps developers explore software engineering roles and prepare for interviews. Pick a job to start a conversation about its requirements, or paste your own description and ask for feedback on a cover letter.

## Run the app

Use Python 3.12+ and [uv](https://docs.astral.sh/uv/). From the repository root, run

```sh
uv sync --locked
cp -n .env.example .env
```

Set `OPENAI_API_KEY` in your local `.env`. To change models, set `MODEL` to a model that supports streaming through the OpenAI Responses API.

```sh
uv run uvicorn app.main:app --reload
```

Open [Career Assistant](http://127.0.0.1:8000). Select a job to reveal its actions. Choose **Discuss in chat** to put the description in the message box. Review the draft before sending it. Each request sends the conversation so far to OpenAI. Reloading the page clears the browser's chat history.

## Browse offline

With Node.js 22+, run `npm start` to browse the job listings and sample resume without an API key. Both servers default to port 8000, so stop FastAPI first or run `PORT=8001 npm start`.

## How it works

- FastAPI serves the browser client from `web/`. The client reads server-sent events from `POST /api/chat` and renders each text fragment as it arrives.
- `GET /api/vacancies` returns compact job cards. `GET /api/vacancies/{id}` returns the full posting.
- `GET /api/resume` returns the contents of `data/resume.md` in the `text` field for the Resume tab.
- `POST /api/vacancies/analyze` accepts `{"text": "Job description"}`. It sends the job description and the full contents of `data/resume.md` to OpenAI and returns job details, a match score from 0 to 100, strengths, and gaps.
- The 30 fictional listings in `data/vacancies.json` use annual AUD ranges and monthly USD or EUR ranges. The sample resume and interview notes are separate files. Chat only sees content you send.

## Development

Run `uv run python -m unittest discover -s tests` to check the API with mocked model responses.

Branch from `main` for each change. Use short-lived branches such as `codex/feature/job-filters` or `codex/fix/chat-timeout`. Open a pull request back to `main` after testing.

Use [Conventional Commits](https://www.conventionalcommits.org/) with a short English summary, for example `feat(jobs): filter vacancies by city`, `fix(chat): preserve whitespace between chunks`, or `refactor(api): extract salary formatting`.
