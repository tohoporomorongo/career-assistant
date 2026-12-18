# Career Assistant

Career Assistant helps developers explore software engineering roles and prepare for interviews. Pick a job to start a conversation about its requirements, or paste your own description and ask for feedback on a cover letter.

## Repository layout

- `services/api/` contains the TypeScript HTTP API and its tests. npm manages this workspace from the root.
- `services/ai/` contains the FastAPI app, agent, Python tests and uv project.
- `web/` contains the browser UI. Both services use the shared files in `data/`.
- `infra/` is reserved for deployment configuration.

## Run the app

Use Node.js 22+, Python 3.12+ and [uv](https://docs.astral.sh/uv/). From the repository root, run

```sh
npm ci
uv sync --directory services/ai --locked
cp -n .env.example .env
```

Set `OPENAI_API_KEY` in your local `.env`. To change models, set `MODEL` to a model that supports streaming through the OpenAI Responses API.

```sh
npm run dev
```

Open [Career Assistant](http://127.0.0.1:3000). Select a job to reveal its actions. Choose **Discuss in chat** to put the description in the message box. Review the draft before sending it. Each request sends the conversation so far to OpenAI. Reloading the page clears the browser's chat history.

`npm run dev` starts both services. If Uvicorn is already running on port 8000, start only Node.js with `npm run api`. To work with Python auto-reload, run `uv run --directory services/ai --locked uvicorn app.main:app --reload` and `npm run api` in separate terminals. Use `PORT` for Node.js and `AI_PORT` for the Python service.

## Browse offline

Run `npm start` to browse the job listings and sample resume without an API key at [port 8000](http://127.0.0.1:8000). Use `PORT=8001 npm start` if FastAPI is running.

## How it works

- Node.js serves `web/` and the read-only data API. It forwards only the two AI POST routes to FastAPI on localhost. Both services read the same files in `data/`.
- FastAPI runs the chat agent and resume analysis. The browser receives server-sent events from `POST /api/chat` through Node.js as each text fragment arrives.
- `GET /api/vacancies` returns compact job cards. `GET /api/vacancies/{id}` returns the full posting.
- `GET /api/resume` returns the contents of `data/resume.md` in the `text` field for the Resume tab.
- `POST /api/vacancies/analyze` accepts `{"text": "Job description"}`. It sends the job description and the full contents of `data/resume.md` to OpenAI and returns job details, a match score from 0 to 100, strengths, and gaps.
- The 30 fictional listings in `data/vacancies.json` use annual AUD ranges and monthly USD or EUR ranges. The sample resume and interview notes are separate files. When the chat agent searches the catalog, matching job cards are also sent to OpenAI. The agent cannot read the resume or interview notes.

## Node.js server

The Node.js service uses TypeScript and the built-in HTTP server. All npm dependencies are development tools.

| Module under `services/api/src/` | Responsibility |
| --- | --- |
| `start.ts`, `config.ts`, `python.ts` | Read ports and launch the requested services |
| `server.ts` | Route requests and handle errors |
| `vacancies/` | Read job postings and format compact cards |
| `resume.ts` | Read the saved resume |
| `http/` | Serve browser assets, write JSON and stream FastAPI responses |

Run `npm run typecheck` to check the server and tests. Use `npm run format` to format TypeScript.
Run `npm run build` to compile the server into `services/api/dist/`. With FastAPI already running, start the compiled server with `node services/api/dist/start.js`.

## Search jobs in chat

Try “Find remote Node.js jobs starting at A$130,000 per year.” The model chooses filters and Python checks the local catalog. A salary range matches any overlapping offer, including the endpoints. A starting salary constraint checks the advertised lower bound. Monthly and yearly amounts are compared in the same currency without exchange-rate conversions.

Chat limits live in `app/config.py`. Each message gets up to five steps with 1,024 output tokens per step. The fifth step is reserved for the final answer. Two retries are shared across all steps for transient connection and HTTP errors when opening a stream. A single 30-second deadline covers the entire exchange. Interrupted streams are never replayed.

Register tools in `app/agents/tools.py` by pairing the Python handler with its Pydantic input model. The function name, docstring and model generate the tool definition. Only registered handlers can run.

## System prompts

Edit [chat.md](app/prompts/chat.md) to change how the agent searches and responds.
Edit [analysis.md](app/prompts/analysis.md) to change how the assistant compares a job with the resume.
The API reads both files at startup. Restart FastAPI after editing either file.

## Development

Run `npm test` for the Node.js routes and streaming proxy. Run `uv run --directory services/ai --locked python -m unittest discover -s tests` for FastAPI and the agent with mocked model responses.

Branch from `main` for each change. Use short-lived branches such as `codex/feature/job-filters` or `codex/fix/chat-timeout`. Open a pull request back to `main` after testing.

Use [Conventional Commits](https://www.conventionalcommits.org/) with a short English summary, for example `feat(jobs): filter vacancies by city`, `fix(chat): preserve whitespace between chunks`, or `refactor(api): extract salary formatting`.
