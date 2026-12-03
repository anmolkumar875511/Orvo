# Orvo internals

How each part works, in the order it was built. The [README](../README.md) has the overview, setup and
the rules in short form.

## Victory features

**Source scoring.** Every source gets `score = 0.45 × credibility + 0.35 × relevance + 0.20 × freshness`, from 0 to 1.

| Part        | How it is found                                                                                                                                                                                                                                     |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Credibility | Rules by domain. Government and academic sites 0.9 to 0.95, peer-reviewed journals 0.92, major news 0.8, uploaded documents 0.7, Wikipedia 0.65, other `.org` 0.6, companies 0.5, blogs 0.25, forums 0.2. The lists are in `config/credibility.js`. |
| Relevance   | Cosine similarity between the source text and the goal of the task that found it, using embeddings, mapped onto 0 to 1.                                                                                                                             |
| Freshness   | Halves every 3 years, or every 45 days for news-type questions. Unknown dates count as 0.5. Uploaded documents have no freshness.                                                                                                                   |

If embeddings fail, relevance is left out and the other weights are rescaled, so scoring never blocks a run. The weights and thresholds are in `config/constants.js` (`SCORING`, `LABEL`).

**Claim labels.** The model never decides a label. `claimStatus.js` does, from the sources and their scores. Two pages of one site count once, and each uploaded document counts once.

| Label       | Rule                                                                                             |
| ----------- | ------------------------------------------------------------------------------------------------ |
| Verified    | 2 or more independent sites support it, and their average score is at least 0.5                  |
| Conflicting | Credible sources (score at least 0.4) on both sides. A weak opposing source is treated as noise. |
| Uncertain   | One site, only weak sites, or no source                                                          |

Confidence follows the scores: better and more sources raise it, and a conflict shows how strong each side is. Labels are recomputed from the evidence after every scoring step.

**Critic loop.** After the first fact check, the Critic reviews all claims, can run 1 or 2 web searches against them, and returns gaps, conflicts, weak claims and up to 3 follow-up tasks (research, or a re-check of named claims). The orchestrator runs the follow-ups (skipping goals it already has), scores the new sources, fact-checks the new claims, and asks the Critic again. It stops when the Critic has nothing serious, at `MAX_CRITIC_ROUNDS` (default 2), or when the budget is short. If the Critic fails, the run continues without it. Weak claims get a note, and the report lists each round.

**Memory.** When a run finishes, the Summarizer's short summary is saved with an embedding. A new question recalls up to 3 memories above a similarity threshold (not its own earlier answer to the identical question), gives them to the Planner and the Analyst as unverified context, and shows them in the workspace and on the saved run. `GET/DELETE /memory` and the Memory page let the user see and forget them. Memory is a bonus: if it fails, the run goes on.

**Workflow graph.** The Graph tab (React Flow) draws the planner and every step as a node, coloured by status, with the real dependencies as edges and dashed edges from a Critic to the follow-ups it asked for. It updates live as events arrive. Click a node to see its tools, claims, result or error. After the run, a slider and Play button replay it event by event. Every task now stores its real `dependsOn` (including `verify`, `critic-rN` and `report`), so `/graph` and the client build the same graph.

## Web app

Start the server and the client, open http://localhost:5173, ask a question.

| Page                     | What it does                                                            |
| ------------------------ | ----------------------------------------------------------------------- |
| Home `/`                 | Query box (Ctrl+Enter to start), three example questions, server status |
| Research `/research/:id` | The live workspace and, when the run ends, the report                   |
| History `/history`       | Past runs, newest first                                                 |
| Documents `/documents`   | Upload, list and remove PDF / text / Markdown files                     |

**The workspace.** Left: the five agents with their state, and the task list with durations and errors. Centre: two tabs. _Activity_ is a live feed (latest first) of plans, tasks, tool calls with their results, and claims. _Report_ shows the answer with numbered citations, key takeaways, claims grouped as Verified / Sources disagree / Uncertain with confidence and source chips, and the limits of the research. Right: the numbered sources. Clicking a citation scrolls to its source. The report opens by itself when the run ends. Cancel and Run again are in the header.

**How it works (MVC).**

```
client/src/
├─ api/          http, research.api, document.api, eventTypes, queryKeys
├─ store/        runReducer (pure), runSelectors (pure), runStore (zustand), uiStore
├─ hooks/        useRunStream, useRunView, useResearch, useHistory, useDocuments, ...
├─ components/   ui/, layout/, query/, agents/, timeline/, report/
├─ pages/        Home, Research, History, Documents
└─ utils/        feed, references, citations, format, query
```

- `useRunStream` opens `EventSource` on `/research/:id/stream`. The server replays past events first, so a finished run is rebuilt the same way as a live one. Events go through `reduceEvent`, which ignores anything it has already seen, so reconnects are safe.
- Live state (tasks, tool calls, claims found) comes from events. The saved run (report, final claim labels, sources) comes from `GET /research/:id` and is refetched after the fact check and when the run ends.
- Citations: the model writes `[s3]`; the app shows `[1]`, numbered by first use. Unknown labels are never shown.
- The answer is rendered with `react-markdown`, which does not run raw HTML from the model.
- The workspace route is lazy-loaded, so the markdown renderer is not in the first download.

**Client tests.** `npm --prefix client test` covers the reducer, selectors, feed and utilities, the stream hook (with a fake `EventSource`), every report and panel component, and each page. `tests/fixtures/serverRun.json` was produced by the server's own `buildReport` and `researchView`, so a change to the data shape on one side fails a test on the other. Regenerate it after changing either view.

## Tools

Agents call tools only through `services/tools/registry.js`. It checks input with Zod, enforces which agent may use which tool, counts the tool budget, adds a timeout, and emits `tool:called` / `tool:result` events. A failed tool returns `{ ok: false, error }` so the agent can react; a spent budget throws.

| Tool           | Used by                          | Notes                                                            |
| -------------- | -------------------------------- | ---------------------------------------------------------------- |
| `webSearch`    | Researcher, Fact Checker, Critic | Tavily, cached 6 h, `topic: "news"` for recent events            |
| `wikipedia`    | Researcher                       | Article intros, cached 24 h                                      |
| `calculator`   | Analyst                          | mathjs with `import`, `evaluate`, `parse`, `createUnit` disabled |
| `docRetrieval` | Researcher, Fact Checker         | Top-k cosine search over uploaded documents                      |

```js
import { toolRegistry } from './services/tools/index.js';

toolRegistry.describe('researcher'); // tool list + JSON schema for the prompt
await toolRegistry.run('webSearch', { query: '...' }, { agent: 'researcher', budget, emit });
```

Every search-type tool returns sources in one shape: `{ url, title, domain, publishedAt, snippet }`.

### Documents API

```
POST   /api/v1/documents       multipart field "file" (.pdf, .txt, .md, 10 MB max)
GET    /api/v1/documents
DELETE /api/v1/documents/:id
```

Upload extracts text, splits it into overlapping chunks (about 800 characters), embeds them in batches, and stores them in MongoDB. Needs `MONGO_URI` and `EMBEDDING_MODEL`.

## Agents

Five agents extend `BaseAgent` and expose one method: `run(task, context)`. It returns `{ findings, claims, sources, notes }` (the Planner adds `plan`, the Summarizer adds `report`).

| Agent        | Tools                                    | Model tier | Output                                             |
| ------------ | ---------------------------------------- | ---------- | -------------------------------------------------- |
| Planner      | none                                     | fast       | Task DAG: 1 to 6 researcher and analyst tasks      |
| Researcher   | `webSearch`, `wikipedia`, `docRetrieval` | fast       | Findings and cited claims                          |
| Analyst      | `calculator`                             | fast       | Derived claims and notes                           |
| Fact Checker | `webSearch`, `docRetrieval`              | fast       | A label for each claim                             |
| Summarizer   | none                                     | smart      | Report: answer, verified / conflicting / uncertain |

How they work:

- **Tool loop.** A tool agent replies with JSON each turn: `{"action":"tools","calls":[...]}` (up to 3 calls in parallel) or `{"action":"final","output":{...}}`. After its allowed tool rounds (2), or when the tool budget runs out, it must give a final answer. Repeated identical calls are not run twice.
- **No shared chat.** Agents never talk to each other. They read earlier results and write sources and claims through the run context (`services/orchestrator/runContext.js`), which the orchestrator owns.
- **No invented sources.** Search results get labels `[s1]`, `[s2]` when they are shown to the model. A claim can only cite labels that a tool returned; any other label is dropped and noted.
- **Labels come from code.** The model never decides "verified". `claimStatus.js` does: two independent sites (an uploaded document counts as one site) means verified; sources on both sides means conflicting; anything else is uncertain. Source scoring (see Victory features) then weights this by source quality.
- **Stateless and bounded.** Agents hold no run state, so tasks can run in parallel. `run()` is wrapped in the per-agent timeout from the budget guard.

```js
import { agents } from './services/agents/index.js';
import { createRunContext } from './services/orchestrator/runContext.js';

const context = createRunContext({
  runId,
  query,
  budget,
  publish: (type, data) => eventBus.emit(runId, type, data),
});
const { plan } = await agents.planner.run({ id: 'plan', goal: query }, context);
```

A run without the Critic uses about 10 to 17 model calls. Each Critic round adds about 2 to 6 (the Critic, follow-up research, a re-check). The default `MAX_LLM_CALLS_PER_RUN=30` fits two rounds. When the budget is short, the Critic loop is skipped and the run still finishes.

Prompts live in `src/prompts/`, one file per agent plus `shared.js` (tool protocol and formatting).

## Orchestrator and research API

`POST /research` saves a run, starts it in the background, and returns `202 { id }`. The client then opens the stream and, when it ends, fetches the finished run.

```
POST   /api/v1/research               { query, documentIds? }  ->  202 { id }
GET    /api/v1/research               history (?limit=20)
GET    /api/v1/research/:id           plan, tasks, claims, sources, report, usage
GET    /api/v1/research/:id/stream    live events (SSE), replays past events
GET    /api/v1/research/:id/graph     { nodes, edges } for the workflow graph
GET    /api/v1/memory                 what Orvo remembers
DELETE /api/v1/memory/:id             forget one memory
POST   /api/v1/research/:id/rerun     same question as a new run -> 202 { id }
POST   /api/v1/research/:id/cancel    stop after the current step -> 202
```

**Flow of a run**

1. **Recall.** Related earlier research is looked up (see Memory below).
2. **Plan.** The Planner makes a task DAG. If planning fails, one researcher takes the whole question.
3. **Execute.** Tasks whose dependencies are done run together (`Promise.all`). A task that depends on other tasks starts when all of them have finished.
4. **Score and verify.** Sources are scored, claims are labeled, the Fact Checker checks them (a saved task named `verify`), and new sources are scored.
5. **Critic loop.** Up to `MAX_CRITIC_ROUNDS` rounds of: the Critic reviews, follow-up tasks run, new claims are checked (see below).
6. **Synthesize.** The Summarizer writes the cited report (a saved task named `report`).
7. **Save.** The report is stored first, then `report:ready` is sent, so a client that reacts to the event always finds the finished run. A short summary is then saved as memory.

**When things go wrong**

| Situation                                        | What happens                                                                     |
| ------------------------------------------------ | -------------------------------------------------------------------------------- |
| A task fails or times out                        | It is marked `failed`, with the reason. The run goes on.                         |
| All tasks a task depends on failed               | That task is `skipped`.                                                          |
| The run budget is reached                        | New tasks are skipped, and the run still finishes with what it has.              |
| The model budget is gone before verify or report | Those steps are skipped and a report is built from the claims without the model. |
| The Summarizer fails                             | Same no-model report.                                                            |
| No task produced any claim                       | The run fails with `NO_EVIDENCE`.                                                |
| You cancel                                       | The current step finishes, then the run stops as `cancelled`.                    |
| The server restarts mid-run                      | On start, open runs are marked `failed` (`SERVER_RESTARTED`).                    |

**What is saved.** `Research`, `Task`, `AgentRun` (tool calls and usage per task), `Claim`, `Source` and `Event`. Past events replay from memory, or from the database after a restart. At most 3 runs are active at once (`ORCHESTRATOR.MAX_ACTIVE_RUNS`). Runs need `MONGO_URI`; without it the API answers `503 DB_UNAVAILABLE`.

**Event payloads.** Task events carry `taskId`: `plan:created` `{ tasks, memories }`, `task:started` `{ taskId, goal, dependsOn, spawnedBy, round }`, `round:started` `{ round }`, `critic:challenge` `{ taskId, round, gaps, conflicts, weakClaims, followUps }`, `task:done` `{ taskId, status, summary, claims }` (or `error` / `reason`), `tool:called` and `tool:result` (with `taskId`), `claim:added` `{ id, text, sourceIds, taskId }`, `factcheck:result` `{ checked, verified, conflicting, uncertain }`, `report:ready` `{ title }`, `run:failed` `{ error, code, cancelled }`.

## Server layout

```
server/src/
├─ config/         env (Zod-validated), db, constants
├─ models/         Research, Task, AgentRun, Claim, Source, Event, Document
├─ views/          documentView, researchView
├─ controllers/    thin: health, research, stream, document, dev
├─ middlewares/    validate, rateLimit, errorHandler
├─ prompts/        one file per agent + shared
├─ routes/         wiring only
├─ services/
│  ├─ llm/         aipipe.provider, llmClient, jsonGuard, budgetGuard
│  ├─ agents/      BaseAgent, planner, researcher, analyst, factChecker, summarizer, claimStatus, report
│  ├─ tools/       registry, webSearch, wikipedia, calculator, docRetrieval
│  ├─ documents/   documentService, documentRepo, extractText
│  ├─ research/    researchService
│  └─ orchestrator/ orchestrator, taskRunner, taskTracker, taskGraph, runContext, researchRepo, eventBus, eventHistory, fakeRun
├─ utils/          AppError, asyncHandler, logger, withTimeout, sse, cache, cosine, chunkText, source
└─ validators/     Zod schemas
```
