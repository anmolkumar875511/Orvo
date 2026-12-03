# Demo kit

Everything for showing Orvo without depending on network or quota on the day.

| File                     | What it is                                                                  |
| ------------------------ | --------------------------------------------------------------------------- |
| `sample-pilot-report.md` | A made-up report. Upload it on the Documents page for the third demo query. |
| `runs/`                  | Saved runs (one JSON file each). Load them with `npm run demo:import`.      |

The three demo questions are the example cards on the home page. Full script: [docs/DEMO.md](../docs/DEMO.md).

## Save a run

After a run you like has finished (open it, check the report, the Critic round and the graph):

```bash
npm run demo:export -- <runId> 1-conflicting-evidence
npm run demo:export -- <runId> 2-calculation
npm run demo:export -- <runId> 3-document
```

The run id is the last part of the address: `/research/<runId>`. Only runs that finished (`done`)
can be saved. Each file holds the run, its tasks, claims, sources, tool calls and every event, so
the report, the graph and the replay all work from it. Commit the files.

## Load them (new database, or after a reset)

```bash
npm run demo:import                      # every file in demo/runs
npm run demo:import -- 2-calculation     # one file
```

Each run is stored under its original id, and importing again replaces it, so this is safe to
repeat. The command prints the address of each run.
