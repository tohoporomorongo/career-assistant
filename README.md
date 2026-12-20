# Career Assistant

Career Assistant helps developers explore software engineering roles and prepare for interviews. Pick a job to start a conversation about its requirements, or paste your own description and ask for feedback on a cover letter.

## Repository layout

- `services/api/` contains the TypeScript HTTP API and its tests. npm manages this workspace from the root.
- `services/ai/` contains the FastAPI app, agent, Python tests and uv project.
- `web/` contains the browser UI. Both services use the shared files in `data/`.
- `infra/schema.sql` defines the local PostgreSQL vacancies table.

## Run the app

Use Node.js 22+, Python 3.12+ and [uv](https://docs.astral.sh/uv/). From the repository root, run

```sh
npm ci
uv sync --directory services/ai --locked
cp -n .env.example .env
```

Start Docker Desktop. Set a local `CAREER_DB_PASSWORD` and `OPENAI_API_KEY` in your local `.env`. To change models, set `MODEL` to a model that supports streaming through the OpenAI Responses API.

```sh
docker compose up -d --wait db
npm run db:seed
npm run dev
```

Open [Career Assistant](http://127.0.0.1:3000). Select a job to reveal its actions. Choose **Discuss in chat** to put the description in the message box. Review the draft before sending it. Each request sends the conversation so far to OpenAI. Reloading the page clears the browser's chat history.

Both `npm run dev` and `npm start` start the API on port 3000 and FastAPI on port 8000. If Uvicorn is already running on port 8000, start only Node.js with `npm run api`. To work with Python auto-reload, run `CAREER_API_PORT=3000 uv run --directory services/ai --locked uvicorn app.main:app --reload` and `npm run api` in separate terminals. Use `PORT` for Node.js and `AI_PORT` for the Python service.

## Run the app in Docker Desktop

Use the same root `.env` and database as local development. Start PostgreSQL and run `npm run db:seed` as above when setting up a new database. Then run from the repository root:

```sh
docker compose up -d --build --wait
docker compose ps
curl http://127.0.0.1:3001/health
curl 'http://127.0.0.1:3001/api/vacancies?city=Sydney'
```

Open [the containerized app](http://127.0.0.1:3001). Compose maps Mac port 3001 to container port 3000. Set `DOCKER_API_PORT` to change the published port. The container connects to PostgreSQL at `db:5432`. Both copies of the API share the same data. The health check verifies that the API can query the versioned vacancies table.

The [Dockerfile](services/api/Dockerfile) compiles TypeScript in a separate build stage. The runtime runs as the node user. Compose mounts the resume read-only and supplies the database password at runtime. Rebuild the image after changing TypeScript or web assets.

The [FastAPI image](services/ai/Dockerfile) installs dependencies from `uv.lock`. Node.js forwards chat and analysis to `ai:8000`. The agent calls `api:3000` to search vacancies. Both names resolve inside the Compose network. FastAPI needs no published port or local Python process. Only the AI container receives `OPENAI_API_KEY` at runtime. Its health check tests HTTP readiness without calling OpenAI.

Use `docker compose logs -f api ai` for logs and `docker compose stop api ai` to leave only PostgreSQL running. Rebuild after editing Python code or prompts.

## Local Kubernetes with kind

On macOS, use Docker Desktop, kind, kubectl and Node.js 22+. Keep the seeded Compose database running. Both APIs write to the same PostgreSQL instance via port 5432. From the repository root, create the cluster once:

```sh
docker compose up -d --wait db
kind create cluster --name career-assistant --config infra/k8s/kind.yaml --wait 120s
bash infra/k8s/metrics.sh
```

Build and deploy after code changes:

```sh
docker compose build api ai
bash infra/k8s/deploy.sh
kubectl --context kind-career-assistant get pods,services
curl http://127.0.0.1:3002/health
curl 'http://127.0.0.1:3002/api/vacancies?city=Sydney'
```

The script loads local images into kind, copies the resume into a ConfigMap and creates separate database and OpenAI Secrets. Rerun it after changing the resume or credentials. The cluster retains these values until removed. The API listens through NodePort 30002 mapped to [localhost:3002](http://127.0.0.1:3002). FastAPI is internal. Both deployments use service DNS with service environment injection disabled to avoid a conflict with the numeric `AI_PORT` setting.

The API liveness probe calls `/live` to check the HTTP process. Readiness uses `/health` to verify PostgreSQL access before routing traffic. Rebuild the image before applying a manifest that introduces a new probe.

Watch an update with `kubectl --context kind-career-assistant get pods -l app=api -w`. Use distinct image tags for releases and keep both images in kind. A rollback restores the previous pod template, so reusing a tag can cause the same code to run again.

### CPU autoscaling

The [API autoscaler](infra/k8s/hpa.yaml) manages 1–5 replicas. Its target is 60% of the 50m CPU request, averaging 30m per pod. Scale-down uses a 30-second stabilization window for local testing. Metric sampling and controller checks add time. FastAPI stays at one replica.

Run `kubectl --context kind-career-assistant get hpa api -w` in one terminal. In another, run `node infra/k8s/load.mjs` for one minute of local vacancy reads. Watch the replica count after the test ends. Use `kubectl --context kind-career-assistant describe hpa api` for scaling events and `kubectl --context kind-career-assistant top pods` for current usage.

The Metrics Server setup is specific to this single-node kind cluster. It trusts the local kubelet certificate and connects by node hostname. Rerun `bash infra/k8s/metrics.sh` if the node IP or certificate changes.

To remove this local cluster and its resources, run `kind delete cluster --name career-assistant`. Compose and its database volume stay in place.

## How it works

- Node.js serves `web/` and the vacancy API. It forwards only the two AI POST routes to FastAPI. The agent requests compact cards from `GET /api/vacancies`. The internal endpoint accepts the same filters and returns full postings. The launcher sets `CAREER_API_PORT`, which defaults to 3000 for standalone FastAPI.
- FastAPI runs the chat agent and resume analysis. The browser receives server-sent events from `POST /api/chat` through Node.js as each text fragment arrives.
- `GET /api/vacancies` returns compact job cards. `GET /api/vacancies/{id}` returns the full posting.
- `GET /api/resume` returns the contents of `data/resume.md` in the `text` field for the Resume tab.
- `POST /api/vacancies/analyze` accepts `{"text": "Job description"}`. It sends the job description and the full contents of `data/resume.md` to OpenAI and returns job details, a match score from 0 to 100, strengths, and gaps.
- The 30 fictional listings in `data/vacancies.json` use annual AUD ranges and monthly USD or EUR ranges. The sample resume and interview notes are separate files. When the chat agent searches the catalog, matching job cards are also sent to OpenAI. The agent cannot read the resume or interview notes.

## Node.js server

The Node.js service uses TypeScript and Express 5. The API and seed script connect to PostgreSQL with `pg`.

| Module under `services/api/src/` | Responsibility |
| --- | --- |
| `start.ts`, `config.ts`, `python.ts` | Read ports and launch the requested services |
| `server.ts` | Route requests and handle errors |
| `vacancies/` | Manage vacancies in PostgreSQL and format compact cards |
| `resume/` | Serve the resume through an Express router and read it from disk |
| `http/` | Handle HTTP errors and stream FastAPI responses |

Run `npm run typecheck` to check the server and tests. Use `npm run format` to format TypeScript.
Run `npm run build` to compile the server into `services/api/dist/`. With FastAPI already running, start the compiled server with `node services/api/dist/start.js`.

## Search jobs in chat

Try “Find remote Node.js jobs starting at A$130,000 per year.” The model chooses filters, Python passes them to Node.js, and PostgreSQL selects the matching postings. A salary range matches any overlapping offer, including the endpoints. A starting salary constraint checks the advertised lower bound. Monthly and yearly amounts are compared in the same currency without exchange-rate conversions.

Chat limits live in `services/ai/app/config.py`. Each message gets up to five steps with 1,024 output tokens per step. The fifth step is reserved for the final answer. Two retries are shared across all steps for transient connection and HTTP errors when opening a stream. A single 30-second deadline covers the entire exchange. Interrupted streams are never replayed.

Register tools in `services/ai/app/agents/tools.py` by pairing the Python handler with its Pydantic input model. The function name, docstring and model generate the tool definition. Only registered handlers can run.

## System prompts

Edit [chat.md](services/ai/app/prompts/chat.md) to change how the agent searches and responds.
Edit [analysis.md](services/ai/app/prompts/analysis.md) to change how the assistant compares a job with the resume.
The API reads both files at startup. Restart FastAPI after editing either file.

## Continuous integration

Five independent GitHub Actions workflows run on pushes to `main`, `feature/**`, `fix/**` and `chore/**`, and on pull requests targeting `main`. Each workflow can also be run manually once it is on the default branch.

- [Formatting](.github/workflows/format.yml) checks TypeScript formatting with Prettier.
- [Typecheck](.github/workflows/typecheck.yml) checks TypeScript types in the API and tests.
- [Tests](.github/workflows/tests.yml) runs API tests with a disposable PostgreSQL 16 database and Python tests with mocked OpenAI responses.
- [Build](.github/workflows/build.yml) compiles the TypeScript API.
- [Docker](.github/workflows/docker.yml) builds the API and FastAPI images in parallel without publishing them.

## Development

Run `npm test` for the Node.js routes and streaming proxy. Run `uv run --directory services/ai --locked python -m unittest discover -s tests` for FastAPI and the agent with mocked model responses.

Branch from `main` for each change. Use short-lived branches such as `feature/job-filters` or `fix/chat-timeout`. Open a pull request back to `main` after testing.

Use [Conventional Commits](https://www.conventionalcommits.org/) with a short English summary, for example `feat(jobs): filter vacancies by city`, `fix(chat): preserve whitespace between chunks`, or `refactor(api): extract salary formatting`.

## Local PostgreSQL

Set CAREER_DB_PASSWORD in the root .env before the first start. With Docker running, run these commands from the repository root.

```sh
docker compose up -d --wait db
docker compose ps
npm run db:seed
```

The seed command creates the table and imports data/vacancies.json only if the table is empty. Run this once for a new database. The API uses PostgreSQL for normal operation.

In DBeaver use PostgreSQL at 127.0.0.1 on port 5432, database career_assistant, user career and the password from CAREER_DB_PASSWORD. The image initializes credentials on first startup. Changing .env alone will not change an existing database password.

Run `docker compose stop db` to stop PostgreSQL and keep the data in the named volume.

## Vacancy search

`GET /api/vacancies` combines optional query parameters with AND and returns cards ordered by id. Without filters it returns the entire catalog.

- `city` matches a complete city name. `title` matches a literal substring of the title. `keyword` searches the description or company name. These searches ignore case.
- `format` accepts remote, hybrid or on-site. `currency` accepts AUD, USD or EUR.
- `salary_min` and `salary_max` are inclusive nonnegative whole numbers. Either requires currency and `period` (month or year). The period specifies the input units. Results keep their original pay periods.
- `starting_salary=true` checks the lower end of each offer. The default is overlap with the requested range. Invalid filters return HTTP 400.

Example: `GET /api/vacancies?city=Sydney&currency=AUD&period=year&salary_min=150000&starting_salary=true`

## Vacancy CRUD

Use http://127.0.0.1:3000/api/vacancies in Postman. For POST send a JSON object with all fields from one data/vacancies.json entry except id. PostgreSQL generates the id and starts version at 1.

For existing databases, run `npm run db:seed` once to apply the schema changes. Existing rows keep their data. Use `GET /api/vacancies?city=Sydney` to filter cards by city (case insensitive). The index on (lower(city), id) supports lookup and ordering. PostgreSQL may choose a scan for small tables or common cities.

To test optimistic locking, fetch a full vacancy by id, remove id from the body and keep version. Send two PUT requests with different titles and the same version. The first returns the updated posting with an incremented version. The second returns 409. Reload the current posting and resolve the conflict before resubmitting. A missing or invalid version returns 400. A missing record returns 404. Direct SQL edits must also increment version to invalidate earlier copies. DELETE still operates by id alone.

| Method | Path | Result |
| --- | --- | --- |
| POST | /api/vacancies | 201 with the new posting |
| GET | /api/vacancies | 200 with compact cards |
| GET | /api/vacancies/{id} | 200 with the full posting |
| PUT | /api/vacancies/{id} | 200 with the replacement |
| DELETE | /api/vacancies/{id} | 204 with no body |

Run `TEST_POSTGRES=1 npm test` against the local development database to include the integration test. It creates a temporary posting, updates it and deletes it. The identity sequence advances.
