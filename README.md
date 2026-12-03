# orvo

> **Answers, cross-examined.**

Orvo is a multi-agent research system. You ask a hard question. A Planner splits it into tasks,
specialist agents research them with real tools, a Fact Checker tests each claim, and a Critic
attacks the conclusions and asks for more research where the evidence is thin. You get one
evidence-backed report, and you can watch every step live.

<!-- Add a screenshot or GIF of the workspace here: docs/media/workspace.png -->

Built with Node, Express, MongoDB and React. Language: JavaScript (ES modules).

## Features

**Core**

- Specialist agents with clear roles: Planner, Researcher, Analyst, Fact Checker, Summarizer
- A complex question becomes a task graph. Independent tasks run in parallel
- Tools: web search, Wikipedia, calculator, and retrieval from your own documents
- Every finding keeps its sources. The final report cites them with numbered references
- Live view of each agent, task and tool call

**Beyond the basics**

- **Critic and feedback loop.** Finds gaps, conflicts and weak claims, and sends agents back for
  extra research (up to 2 rounds)
- **Source scoring.** Credibility, relevance and freshness for every source
- **Claim labels.** Verified, Conflicting or Uncertain, decided by code and not by the model
- **Memory.** Earlier research helps new questions. You can view and delete it
- **Workflow graph.** Live graph of the run with a replay slider
- **Polish.** Toasts, empty and error states, skeletons, dark mode, phone-friendly layout, and a
  read-only mode for public demos

## Agent roles

| Agent        | Job                                                  | Tools                                    | Model tier |
| ------------ | ---------------------------------------------------- | ---------------------------------------- | ---------- |
| Planner      | Split the question into tasks with dependencies      | none                                     | fast       |
| Researcher   | Find information and sources for one task            | `webSearch`, `wikipedia`, `docRetrieval` | fast       |
| Analyst      | Compare, calculate and find patterns across findings | `calculator`                             | fast       |
| Fact Checker | Check each claim against independent sources         | `webSearch`, `docRetrieval`              | fast       |
| Critic       | Challenge conclusions, find gaps and conflicts       | `webSearch`                              | smart      |
| Summarizer   | Write the final cited report                         | none                                     | smart      |

Agents never talk to each other. They read and write through the orchestrator and a shared run
context, which keeps every step logged and drawable.

## Orchestration strategy

```
Question
   │
   ▼
Planner ──► task graph (DAG)
   │
   ▼
Researchers ──► Analyst ──► Fact Checker ──► Critic ──┐
   ▲                                                  │
   └──────── follow-up tasks (max 2 rounds) ◄─────────┘
                              │
                              ▼
                         Summarizer
                              │
                              ▼
        Report: Verified / Conflicting / Uncertain
```

1. **Plan.** The Planner returns tasks with an id, an agent, a goal and `dependsOn`.
2. **Execute.** Tasks run in dependency order. Tasks that are ready run together.
3. **Verify.** The Fact Checker checks the claims, and sources are scored.
4. **Challenge.** The Critic returns gaps, conflicts, weak claims and follow-up tasks.
5. **Loop.** Follow-ups run, new claims are checked, and the Critic looks again. Stops when nothing
   serious is left, after `MAX_CRITIC_ROUNDS` (default 2), or when the budget is short.
6. **Synthesize.** The Summarizer writes the report, and a short summary is saved as memory.

**Guard rails.** A budget per run (model calls, tool calls, tokens) and a timeout per agent. Every
agent answer is parsed as JSON and checked with Zod, retried once, then the task is marked failed and
the run goes on. Search results and model answers are cached. An agent cannot invent a source: a
claim with no real source is Uncertain. Details of every failure case are in
[docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md).

## Tools

| Tool           | Used by                          | Notes                                                  |
| -------------- | -------------------------------- | ------------------------------------------------------ |
| `webSearch`    | Researcher, Fact Checker, Critic | Tavily, cached 6 h, news mode for recent events        |
| `wikipedia`    | Researcher                       | Article intros, cached 24 h                            |
| `calculator`   | Analyst                          | mathjs, with `import`, `evaluate` and similar disabled |
| `docRetrieval` | Researcher, Fact Checker         | Top-k cosine search over your uploaded documents       |

Agents call tools only through one registry, which checks input, enforces who may use what, counts
the tool budget, applies a timeout and emits events.

## Architecture

Two apps that talk over REST and Server-Sent Events.

```
orvo/
├─ client/    React + Vite + Tailwind, TanStack Query, Zustand, React Flow
├─ server/    Express, MongoDB (Mongoose), Zod
├─ demo/      sample document and saved demo runs
├─ docs/      ARCHITECTURE, DEPLOY, DEMO
└─ render.yaml, .github/workflows/ci.yml
```

**Server: MVC with a service layer.** Models are schemas. Views serialize responses. Controllers are
thin. Services hold the logic and never see `req` or `res`. Routes only wire things up.

```
server/src/
├─ config/       env (Zod), db, constants, credibility lists
├─ models/       Research, Task, AgentRun, Claim, Source, Event, Document, Memory
├─ views/        research, document, memory serializers
├─ controllers/  health, research, stream, document, memory, dev
├─ middlewares/  validate, rateLimit, readOnly, upload, errorHandler
├─ prompts/      one file per agent
├─ routes/
├─ services/     llm, agents, tools, orchestrator, scoring, memory, documents, demo
└─ utils/        AppError, asyncHandler, cache, cosine, chunkText, origin, sse, ...
```

**Client: MVC in React.** `api/` and `store/` are the model, `components/` and `pages/` are the
view, `hooks/` are the controller. Components never call the API directly. One hook opens the
event stream and pushes each event into a store, and every panel reads from that store.

```
client/src/
├─ api/  store/  hooks/  utils/  styles/  routes/
├─ components/   ui, layout, query, agents, timeline, report, graph
└─ pages/        Home, Research, History, Documents, Memory
```

Live updates: the orchestrator emits events on an event bus. The stream endpoint forwards them to the
browser and the same events are saved, so a finished run can be replayed exactly.

## Source scoring and claim labels

`score = 0.45 × credibility + 0.35 × relevance + 0.20 × freshness`, each from 0 to 1.

| Part        | How it is found                                                                                                                                                                                                  |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Credibility | By domain: government and academic 0.9 to 0.95, journals 0.92, major news 0.8, your documents 0.7, Wikipedia 0.65, other `.org` 0.6, companies 0.5, blogs 0.25, forums 0.2. Lists are in `config/credibility.js` |
| Relevance   | Cosine similarity of the source text and the task goal, from embeddings                                                                                                                                          |
| Freshness   | Halves every 3 years, or every 45 days for news-type questions. Unknown date counts 0.5                                                                                                                          |

If embeddings fail, relevance is left out and the other weights are rescaled.

| Label       | Rule                                                                                 |
| ----------- | ------------------------------------------------------------------------------------ |
| Verified    | 2 or more independent sites support it, and their average score is at least 0.5      |
| Conflicting | Credible sources (score at least 0.4) on both sides. A weak opposing source is noise |
| Uncertain   | One site, only weak sites, or no source                                              |

Two pages of one site count once, and each uploaded document counts once. The thresholds are in
`config/constants.js`.

## Setup

Needs Node 20 or newer, a MongoDB database (local or Atlas), an [AI Pipe](https://aipipe.org) token
and a [Tavily](https://tavily.com) key.

```bash
npm run install:all
cp server/.env.example server/.env     # fill in the values below
cp client/.env.example client/.env

npm run dev:server    # http://localhost:5000
npm run dev:client    # http://localhost:5173
```

| Variable (`server/.env`)                                                                     | Meaning                                                             |
| -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| `MONGO_URI`                                                                                  | MongoDB connection string                                           |
| `AIPIPE_TOKEN`                                                                               | AI Pipe token. Stays on the server and is never sent to the browser |
| `LLM_MODEL_FAST`, `LLM_MODEL_SMART`, `EMBEDDING_MODEL`                                       | Model names (check `GET /models` on each AI Pipe base URL)          |
| `TAVILY_API_KEY`                                                                             | Web search                                                          |
| `CLIENT_URL`                                                                                 | Allowed web app origins, comma separated                            |
| `MAX_LLM_CALLS_PER_RUN`, `MAX_TOOL_CALLS_PER_RUN`, `MAX_TOKENS_PER_RUN`, `MAX_CRITIC_ROUNDS` | Budget per run                                                      |
| `READ_ONLY`, `TRUST_PROXY`                                                                   | For deployment (see [docs/DEPLOY.md](./docs/DEPLOY.md))             |

The server starts without `MONGO_URI` in development, so you can work on the stream and client first.
Try the live stream with no agents:

```bash
curl -N http://localhost:5000/api/v1/research/demo-1/stream        # terminal 1
curl -X POST http://localhost:5000/api/v1/dev/fake-run/demo-1      # terminal 2
```

## Commands

| Command                              | What it does                          |
| ------------------------------------ | ------------------------------------- |
| `npm test`                           | Server and client tests               |
| `npm run lint`                       | ESLint for both apps                  |
| `npm run format`                     | Prettier                              |
| `npm run build`                      | Production build of the client        |
| `npm run demo:export -- <id> <name>` | Save a finished run to `demo/runs/`   |
| `npm run demo:import`                | Load the saved runs into the database |

## API overview

Base path `/api/v1`.

```
GET    /health                      status, database state, read-only flag
POST   /research                    { query, documentIds? } -> 202 { id }
GET    /research                    history
GET    /research/:id                plan, tasks, claims, sources, report, usage
GET    /research/:id/stream         live events (SSE), replays past events
GET    /research/:id/graph          nodes and edges for the workflow graph
POST   /research/:id/rerun          same question, new run
POST   /research/:id/cancel         stop after the current step
POST   /documents                   upload .pdf, .txt or .md (10 MB max)
GET    /documents
DELETE /documents/:id
GET    /memory
DELETE /memory/:id
```

Events: `plan:created`, `task:started`, `tool:called`, `tool:result`, `claim:added`, `task:done`,
`factcheck:result`, `critic:challenge`, `round:started`, `report:ready`, `run:failed`.

## Testing

Unit tests cover claim labeling, source scoring, task graph ordering, the JSON guard, budget
guard, cosine search and every tool. Agent and orchestrator tests mock the model and tools with fixed
outputs and check the flow, including failures and the Critic loop. API tests use Supertest. The
client tests cover the reducer, selectors, stream hook (with a fake `EventSource`), every
component and page, and a contract test against a fixture built by the server's own code.
GitHub Actions runs format check, lint, tests and the client build on every push.

## Deploy and demo

- [docs/DEPLOY.md](./docs/DEPLOY.md): MongoDB Atlas, Render, Vercel, and how to protect your quota
- [docs/DEMO.md](./docs/DEMO.md): the three demo questions, a video script and the final checklist
- [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md): how each part works in detail

## Limits and future work

- **No login.** One shared workspace. A public deployment should use `READ_ONLY=true`, or stay private.
- **Free-tier limits.** AI Pipe has a small monthly quota, and the free Render service sleeps when idle.
  Runs are kept small on purpose (about 10 to 17 model calls, more with Critic rounds).
- **A restart stops a run in progress.** It is marked failed and can be started again. Runs are not
  resumed.
- **Credibility is a rule list.** It is by domain type, not by reading the page. It is easy to edit
  but it is coarse.
- **Search depends on Tavily**, and only on one provider at a time.
- **Memory is similarity search** over summaries. There is no vector database, so it suits hundreds
  of memories, not millions.
- **Ideas:** sign-in with per-user history, resuming interrupted runs, a second search provider,
  exporting a report to PDF or Markdown, and a check of the AI Pipe quota before a run.
