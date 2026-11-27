# Inspektor on Databricks: MVP plan

**Goal for Hack Day (Tue 1 Dec 2026, demo due 15:45):** the Inspektor screen we already have, running as a Databricks App, drawing its map, incident, evidence and money figures from tables in Unity Catalog instead of from the simulation in the browser. The AI steps (reading support tickets, predicting a breach, ranking root causes, writing the case) run on Databricks.

**Where we are today:** the [prototype](https://j-henriksson.github.io/Production-line-analysis-/) is a front end only. Every number on it is produced in the browser by `src/sim/store.ts` and four scripted incidents in `src/data/scenarios.ts`. No workspace is connected.

**What this plan is based on:** product names, feature status and syntax were checked against docs.databricks.com on 27 Nov 2026, in the AWS edition; if the workspace is on Azure, availability can differ. Nothing here has been run in the hackathon workspace, and we do not yet know which features Diggibyte has switched on there. [Section 9](#9-first-thing-tuesday-check-what-the-workspace-has) is the list to check on arrival, with a fallback for each item.

## Contents

1. [What the MVP is, and is not](#1-what-the-mvp-is-and-is-not)
2. [Architecture](#2-architecture)
3. [Data in Unity Catalog](#3-data-in-unity-catalog)
4. [Pipeline: from raw rows to what the screen shows](#4-pipeline-from-raw-rows-to-what-the-screen-shows)
5. [The AI steps](#5-the-ai-steps)
6. [The app on Databricks](#6-the-app-on-databricks)
7. [Making it move during the demo](#7-making-it-move-during-the-demo)
8. [Timeline](#8-timeline)
9. [First thing Tuesday: check what the workspace has](#9-first-thing-tuesday-check-what-the-workspace-has)
10. [What to cut, in order](#10-what-to-cut-in-order)
11. [Questions to ask before Tuesday](#11-questions-to-ask-before-tuesday)
12. [After the MVP](#12-after-the-mvp)

## 1. What the MVP is, and is not

Five decisions shape everything below.

1. **Keep the front end.** It is the strongest thing we have. We add a small Node server behind it and deploy both as one Databricks App. We do not rebuild it in Streamlit or re-scaffold it.
2. **Generate the data from the plant config.** `src/data/plant.ts` already describes 40 machines, their conveyors and what a part is worth at each one. The tables are generated from that file, so a station id on the map (`D2`) is the same id in every table.
3. **SQL produces the numbers; the language model only explains them.** Suspect rankings, failure rates, exposed units and SEK come from queries. The model writes the case text and answers questions, and may only quote rows it was given. This is what makes "every claim names its table" true.
4. **Replay, not streaming.** The demo plays back a prepared three-hour incident at speed against a clock the server controls. It looks live, and nothing has to arrive on time for it to work. Real streaming is a later step.
5. **The simulation stays as a fallback.** `?source=sim` keeps today's behaviour. If the workspace has a bad moment during the demo, we switch and keep talking.

**How the MVP answers the track's requirements**

| The track asks for | What the MVP shows | Built from |
|---|---|---|
| AI, running on Databricks | A Databricks App on Unity Catalog tables, AI Functions and a governed model | Sections 4–6 |
| Production data | Which unit went through which machine, with which supplier lot, on which shift | `mes.unit_station_log`, `mes.unit_components` |
| Machine performance | Machine health and component readings next to the product reading | `iot.machine_telemetry` |
| Quality records | Camera verdicts per station, test results per unit | `vision.inference_events`, `mes.test_results` |
| Customer support cases | Swedish, Norwegian, Danish and English tickets, summarised, tagged and tied to a serial number | `crm.support_cases` |
| Detect recurring issues | Symptom counts per week against their own baseline | `gold.symptom_trend` |
| Identify likely root causes | Suspects ranked by how much more often their units fail | `gold.suspect_scores` |
| Predict problems before they escalate | "Breach predicted in N min" per station, and which stations and how many units sit downstream | `gold.station_forecast`, `gold.ripple_paths` |

**Not in the MVP, and we say so on stage**

- Live cameras. The pictures remain stock clips. Camera verdicts are generated rows (a real video model on our clips is a stretch goal, see [5.5](#55-the-video-model-stretch)).
- Connections to a real MES, ERP or CRM. The tables have the shape those systems would deliver.
- Write-back. Approving a case writes an approval record; it does not put a hold in an MES.

## 2. Architecture

```mermaid
flowchart LR
  cfg["plant.ts<br/>stations, links, part values"]
  gen["Generator notebook<br/>history with<br/>planted root causes"]
  subgraph uc["Unity Catalog"]
    raw[("Raw<br/>vision · iot · mes · erp · crm")]
    silver[("Silver<br/>per minute, per unit,<br/>tickets read by AI")]
    gold[("Gold<br/>station state, forecast,<br/>suspects, exposure, incidents")]
    appr[("app.approvals")]
  end
  llm["Language model<br/>Unity Gateway"]
  subgraph app["Databricks App"]
    srv["Node server<br/>/api/*"]
    ui["Inspektor<br/>React front end"]
  end
  cfg --> gen --> raw
  raw -- "pipeline + AI Functions" --> silver --> gold
  gold --> srv
  srv --> ui
  srv <--> llm
  srv --> appr
```

| Piece | Databricks feature | Status in the docs | If we can't use it |
|---|---|---|---|
| Tables, access, lineage | Unity Catalog, Delta | GA | — |
| Raw → silver → gold | Lakeflow pipelines (Spark Declarative Pipelines), SQL | GA | Run the same SQL as `CREATE OR REPLACE TABLE` from a notebook or job |
| Reading tickets | `ai_extract`, `ai_classify` | GA; region-dependent | `ai_query` against any chat model |
| Breach prediction | `ai_forecast`, version 2 | GA; needs a Pro or Serverless warehouse | Linear trend in SQL (`regr_slope`), which is what the browser does today |
| Root-cause ranking | Plain SQL; optionally `ai_top_drivers` | `ai_top_drivers` is Beta and needs the *Predictive AI Functions* preview | Plain SQL is the default, so nothing is lost |
| Case text and questions | A model under `system.ai` through Unity Gateway | Public Preview as an app resource | A `databricks-…` serving endpoint (shown as Legacy), or `ai_query` |
| Free-text data questions | Genie Agent + Conversation API | GA | Drop; the scripted question still works |
| The screen | Databricks Apps, Node.js 22 | GA | Run the Node server on a laptop against the workspace's SQL warehouse |
| Approvals | A Delta table | GA | — |

"GA" in this table means the docs page carries no Preview or Beta label.

Names have moved recently, which matters when following older tutorials: Vector Search is now **AI Search**, Genie spaces appear as **Genie Agents** (the API paths still say `genie/spaces`), Asset Bundles are **Declarative Automation Bundles**, DLT is **Lakeflow Spark Declarative Pipelines**, and Databricks-hosted models are reached through **Unity Gateway** model services.

## 3. Data in Unity Catalog

One catalog, `inspektor` (or whichever catalog we are given). Raw data sits in one schema per source system, and derived tables use the names the Architecture page in the app already shows. The case file quotes table names as fixed strings today; in the MVP they come from `gold.incident_evidence`, so they are the real ones.

| Table | One row per | Key columns | Rows (about) |
|---|---|---|---|
| `app.stations` | station | id, hall, name, kind, baseline, part value (SEK), is a gate | 40 |
| `app.station_links` | conveyor or utility line | from, to | 70 |
| `app.station_reach` | (station, anything downstream of it) | from, to, hops | 900 |
| `vision.inference_events` | clip per camera | time, station, confidence, prediction error, top class | 1.6 M |
| `iot.machine_telemetry` | reading per machine component | time, machine, component, value | 7 M |
| `mes.units` | unit built | serial, product, batch, started, finished | 170 k |
| `mes.unit_station_log` | unit per station visited | serial, station, time, shift | 2 M |
| `mes.unit_components` | component fitted to a unit | serial, component, supplier lot | 680 k |
| `mes.test_results` | test per unit | serial, station, test, value, limits, pass/fail | 510 k |
| `erp.supplier_lots` | lot received | lot, supplier, component, received, incoming-inspection value and limits | 1 k |
| `erp.units_shipped` | unit shipped | serial, customer group, country, ship date | 150 k |
| `crm.support_cases` | support case | case, serial, date, language, free text, warranty cost | 200 |
| `app.approvals` | approved action | incident, action, who, when | grows |

Camera and machine data cover 30 days at one-minute grain; units, lots, shipments and tickets cover 90 days, because the customer side of the story needs a baseline. That is about 1,900 units a day. At these sizes the generator should run in a few minutes. The three `app` tables at the top are exported from `plant.ts` by a script, never typed by hand.

**One timeline.** The prototype squeezes weeks into a minute: the lot is loaded, and moments later the field complaints appear. Real tables need dates that agree with each other, so the generator tells the seal story in two parts:

- *The last four weeks.* Supplier `SUP-114`, a second source for shaft seals, has delivered a handful of lots at the soft edge of tolerance. Each one passed incoming inspection. Units built with them pass the leak test almost as often as any other (about 4 % fail against 2.6 %), ship, and start leaking weeks later. 1,180 are in the field. 17 leakage tickets have arrived in 21 days, in four languages; 15 carry a serial number that traces to a `SUP-114` lot.
- *Today.* Lot `SL-2291` from the same supplier is the softest yet: 68 Shore A, inside 70 ± 3. Within nine minutes of it being loaded, camera confidence on Seal Press S3 (`D2`) falls from 0.97 to about 0.71 while the machine's own readings stay normal. Units carrying it fail the leak test 11.8 % of the time.
- *Decoys with no effect:* a shift change, a press calibration six days ago, humidity in the hall.

These are the figures the screen quotes today. The point of planting them is that the queries in section 4 arrive at them on their own. The detective's job is to join the two parts: what the camera sees this morning is the same cause as the complaints of the last three weeks.

**Test for the data workstream:** a query that ranks seal lots by leak-test failures puts `SL-2291` first, and a query that ranks suppliers by leakage tickets per thousand units shipped puts `SUP-114` first. Neither id appears in either query.

The second incident to plant, if time allows, is compressed air (`U1`): a machine-side fault where telemetry moves first and five machines in Assembly follow. It shows the other half of the product. Spindle wear and the oven come after that.

## 4. Pipeline: from raw rows to what the screen shows

Written as SQL files so they run either as a Lakeflow pipeline or pasted into a notebook. The snippets in this document are sketches to show the idea and have not been run.

| Table | What it holds | Feeds on screen |
|---|---|---|
| `silver.station_quality_1m` | Per station per minute: mean confidence, mean prediction error, clips, defect clips, top class | Station dot, confidence chart |
| `silver.machine_health_1m` | Per machine per minute: each component against its normal band, and a health index | Station frame, machine panel |
| `silver.units` | Per unit: its lots, the machines and shifts it met, its test results, who it shipped to | Everything about tracing |
| `silver.support_cases_en` | Per ticket: English summary, symptom, component, serial number, and the lot behind that serial | Customer signals panel |
| `gold.station_forecast` | Forecast confidence per station for the next 30 minutes | "Breach predicted" |
| `gold.symptom_trend` | Tickets per symptom per week, against the previous eight weeks | Recurring-issue alert |
| `gold.suspect_scores` | Per incident and suspect: units, failure rate, baseline rate, lift | Suspects, ranked |
| `gold.ripple_paths` | Per incident and station reached: when it deviated, state, suspect units there, SEK at stake | The route on the map, the rail, Ripple |
| `gold.exposure_by_stage` | Suspect units by where they are now (in the hall, in the warehouse, in the field) and their cost there | Money at risk, price ladder |
| `gold.incident_evidence` | One row per claim: the figure, the sentence, the table and query it came from | Evidence in the case file |

Three of these carry the product.

**Suspect ranking.** For each thing failing units could have in common (supplier lot, machine, shift), compare the failure rate of the units that had it with the rate across all units:

```sql
-- every suspect lot for leak-test failures, most suspicious first
WITH u AS (
  SELECT c.supplier_lot, (t.result = 'fail')::int AS failed
  FROM mes.test_results t
  JOIN mes.unit_components c USING (serial)
  WHERE t.station = 'E1' AND c.component = 'shaft_seal'
    AND t.ts >= current_timestamp() - INTERVAL 30 DAYS
)
SELECT supplier_lot,
       count(*)                                  AS units,
       avg(failed)                               AS fail_rate,
       (SELECT avg(failed) FROM u)               AS overall_rate,
       avg(failed) / (SELECT avg(failed) FROM u) AS lift
FROM u GROUP BY supplier_lot HAVING count(*) >= 50
ORDER BY lift DESC;
```

The same query runs per machine and per shift, and the results are stacked into `gold.suspect_scores`. If the *Predictive AI Functions* preview is on, `ai_top_drivers` does this across several dimensions and their pairs in one call (control group: the previous weeks; test group: this week).

**Where the flaw goes.** `app.station_reach` already lists everything downstream of each station. An incident's steps are that list joined to each station's first minute of measurable deviation after the incident began, plus the suspect units currently sitting there. Stations with no deviation yet are "exposed". This replaces the hand-written `steps` in `scenarios.ts`.

**Money.** The same rules the browser uses today, moved to one SQL view: a defect costs half the part's value at the station that finds it; a catch is credited with half the value the part would still have gained; units at risk are priced at what they are worth where they sit, and SEK 1,800 each once in the field.

## 5. The AI steps

### 5.1 Reading support tickets

`ai_translate` is tuned for English and lists eight languages; Swedish, Norwegian and Danish are not among them. So we do not translate as a separate step. `ai_extract` reads the ticket in its own language and returns English fields:

```sql
SELECT case_id,
       ai_extract(text, '{
         "summary_en":    {"type": "string", "description": "One-sentence English summary"},
         "serial_number": {"type": "string"},
         "symptom":   {"type": "enum", "labels": ["leakage","noise","vibration","no_start","overheating","other"]},
         "component": {"type": "enum", "labels": ["shaft_seal","bearing","impeller","motor","housing","coating","unknown"]}
       }', options => map('version', '2.1')) AS read
FROM crm.support_cases;
-- returns a VARIANT: read:response.symptom.value, read:response.serial_number.value, …
```

The serial number then joins to `silver.units`, which is how a complaint in Norwegian ends up attached to a supplier lot.

### 5.2 Recurring issues

A count of tickets per symptom and component per week, compared with the previous eight weeks. Leakage on shaft seals going from about one a week to about six is the alert that opens the demo story from the customer side. `ai_detect_anomalies` can do the comparison if the preview is on; a ratio in SQL is enough otherwise.

### 5.3 Predicting a breach

```sql
WITH recent AS (
  SELECT station, minute, conf FROM silver.station_quality_1m
  WHERE minute > :asof - INTERVAL 3 HOURS AND minute <= :asof
)
SELECT * FROM ai_forecast(
  TABLE(recent),
  horizon   => :asof + INTERVAL 30 MINUTES,
  time_col  => 'minute', value_col => 'conf', group_col => 'station',
  version   => '2');
-- returns conf_forecast, conf_lower, conf_upper per station per future minute
```

A station's predicted breach is the first future minute where `conf_forecast` is under the alert threshold (0.80). We compute this at five-minute checkpoints across the demo window in advance, because one call per screen refresh would be slow and costly. We have not tried `ai_forecast` on one-minute data; if it does not behave, bucket to five minutes or fall back to a linear trend.

### 5.4 The detective

The server gives a language model the rows for one incident (`suspect_scores`, `ripple_paths`, `incident_evidence`, the matching tickets) and asks for the case text in a fixed JSON shape: root cause, one sentence per suspect, recommended actions with an owner. Rules in the prompt: use only the figures provided, and attach the source table to every claim. The result is stored with the incident, so it is written once and the demo does not wait on a model.

The question box sends the question plus the same rows and returns an answer with its sources. Models under `system.ai` are reached through Unity Gateway with an OpenAI-compatible API at `https://<workspace>/ai-gateway/mlflow/v1`.

Two upgrades if the basics are done early:

- **Genie Agent** on the gold tables for questions we did not anticipate ("which supplier had the most rejected lots this quarter?"), called through the Conversation API.
- **Agent Bricks** (CLI in Beta): the detective as a deployed agent with tools and MLflow tracing, instead of one prompt in our server. Better story, more to go wrong.

### 5.5 The video model (stretch)

The product is designed around V-JEPA 2, and the checkpoints are public on Hugging Face (`facebook/vjepa2-vitl-fpc64-256` and larger). A real deployment serves it on a GPU endpoint. For the MVP, the honest version is smaller: in a GPU notebook, embed our 15 stock clips, score each clip by its distance from that station's normal clips, and write those rows to `vision.inference_events` alongside the generated ones. That lets us say one true sentence: "these scores came from the model looking at these pixels." It needs GPU compute and internet access from the notebook, neither of which is certain, so it is prepared before Tuesday or skipped.

## 6. The app on Databricks

Databricks Apps run Node.js 22 and support React and Express. One app holds both halves:

```
server/index.js      serves the built front end and /api/*
server/queries/*.sql one file per endpoint
app.yaml             start command and resource bindings
databricks/          plant export script, generator notebook, pipeline SQL
```

```yaml
# app.yaml
command: ['npm', 'run', 'start']        # "start": "node server/index.js"
env:
  - name: WAREHOUSE_ID
    valueFrom: sql-warehouse            # the SQL warehouse added as an app resource
  - name: MODEL_SERVICE_NAME
    valueFrom: model                    # the Unity Gateway model service
  - name: CATALOG
    value: inspektor
```

**Resources to add to the app:** a SQL warehouse (*Can use*), the model service (*Execute*), and select on the `inspektor` schemas for the app's service principal. Optionally a Genie Agent.

**How the server reads data.** The app gets its own identity as `DATABRICKS_CLIENT_ID` and `DATABRICKS_CLIENT_SECRET`. The server exchanges those for a token and runs SQL through the Statement Execution API (`POST /api/2.0/sql/statements` with `warehouse_id` and `wait_timeout`). Each result is cached for two seconds, so twenty people watching cost the same as one.

**The seam in the front end.** `src/sim/store.ts` is the only place state is produced; the map, rail, Ripple page and case file read from it. In `source=dbx` mode its `tick()` stops inventing numbers and applies a snapshot from the server instead. Nothing downstream changes.

| Endpoint | Returns | Replaces |
|---|---|---|
| `GET /api/snapshot` | Per station: confidence, health, component readings, top class, defects, inspected, minutes to predicted breach, exposed or not, SEK lost and saved. Plus open incidents and plant totals | `tick()` in `store.ts` |
| `GET /api/history?station=` | The last two hours of confidence and health for one station | `hist`, `hHist` |
| `GET /api/incidents/:id` | Steps, suspects, evidence, price ladder, impact, actions, case text | Entries in `scenarios.ts` |
| `GET /api/support?incident=` | Tickets with summary, symptom, serial and lot | `SUPPORT_CASES` |
| `POST /api/ask` | An answer with its source tables | The scripted `chat` |
| `POST /api/incidents/:id/approve` | Writes `app.approvals` with the signed-in user (`X-Forwarded-Email`) | `resolve()` |

Status colours stay in the browser: the server sends confidence and the screen compares it with the threshold slider, as now. The screen polls every two seconds and eases between snapshots.

**Things to get right before the first deploy**

- Listen on `DATABRICKS_APP_PORT`.
- `vite`, `@vitejs/plugin-react` and `typescript` are in `devDependencies`. The deploy can skip those, so move them to `dependencies` or deploy a pre-built `dist/`.
- No file over 10 MB. Ours are fine: the largest clip is 0.7 MB.
- A Databricks App sits behind the workspace login. The jury may not be able to open it themselves, so the GitHub Pages link stays as the public version and we demo the Databricks one from our own laptop.

**AppKit**, Databricks' TypeScript and React kit for apps (`databricks apps init`), offers typed SQL queries and caching out of the box. It is the better base for a longer project. For Tuesday it would mean moving a working app into a new scaffold, so we use a plain server now and revisit afterwards. If whoever takes the app workstream tries it this weekend and it goes smoothly, switch.

## 7. Making it move during the demo

The data ends with today's part of the seal story already complete: lot loaded, press drifting, leak test failing, rework queue, slipping orders. The tickets and shipped units from earlier weeks are there from the start. The server keeps a **demo clock**. Starting the scenario sets the clock to just before the lot is loaded, and it then runs at 60× (one plant minute per second), so the three-hour story plays in three minutes. Every query filters on `time <= clock`. Nothing is written during the demo except the approval.

Approving the case moves the clock into a prepared "after" stretch where the lot is quarantined and S3 recovers.

This is a replay and we call it that. The step to real time is to have a job append rows as they happen (Zerobus Ingest writes straight into Delta tables) and to run the pipeline continuously; the queries and the screen stay the same.

## 8. Timeline

### Before Tuesday (Sat 28 – Mon 30 Nov)

Whether preparing code in advance is allowed is still an open question (section 11). If it is not, the same list becomes design notes and we type faster on the day. Databricks Free Edition is enough to prepare most of it on: one small SQL warehouse, up to three apps (each stops after 24 hours and can be restarted), one pipeline per type, no GPU serving, restricted internet access from notebooks.

| Workstream | Prepare | Done when |
|---|---|---|
| **Data** | Export script for `plant.ts`; generator notebook with the seal story planted | Both test queries in section 3 pass |
| **Pipeline and AI SQL** | Silver and gold as SQL files; ticket extraction; forecast checkpoints | `gold.ripple_paths` for the seal incident lists the same stations, in the same order, as the screen does today |
| **App** | `server/`, the `source=dbx` switch in `store.ts`, `app.yaml`; deployed once to any workspace | The map on a Databricks App URL is drawn from a table, and `?source=sim` still works |
| **Detective and pitch** | Prompt and JSON shape for the case text; the business case in SEK; three-minute script | A case text generated from rows reads as well as the scripted one, and every sentence has a source |

One person can hold two workstreams. The app and data workstreams only meet at the endpoint table in section 6, so they can work apart until Tuesday.

### Hack Day (Tue 1 Dec)

We assume the morning talks end around 10:00. With lunch at 12:00, that leaves about five hours of building.

| Time | Milestone |
|---|---|
| 10:00 | Run the workspace checks (section 9). Create schemas, load data. |
| 10:45 | Pipeline has run once. App deployed and showing the simulation: we are on the platform. |
| 11:45 | `/api/snapshot` live. The map is drawn from Delta tables. |
| 12:00 | Lunch |
| 12:45 | Incident, steps, suspects and evidence come from gold tables. Tickets read by `ai_extract` show in the customer panel. |
| 13:45 | Case text and question box answer from the model. Approve writes a row. |
| **14:30** | **Stop adding. Rehearse twice. Record a screen capture as a backup.** |
| 15:15 | Submit. Thirty minutes of slack. |
| 15:45 | Deadline |

## 9. First thing Tuesday: check what the workspace has

| Check | How | If the answer is no |
|---|---|---|
| Can we create a schema and tables? In which catalog? | `CREATE SCHEMA` | Use the catalog and schema we are given; `CATALOG` is one setting |
| Is there a Pro or Serverless SQL warehouse? | SQL Warehouses page | `ai_forecast` is out; use the SQL trend |
| Do AI Functions run in this region? | `SELECT ai_classify('pump leaks', '["leak","noise"]')` | `ai_query` with a chat model, or call the model from the server |
| Which models can we call? | Catalog Explorer → `system.ai`; Serving page | Use whatever chat model exists; the prompt does not depend on one |
| Is *Predictive AI Functions* on? | Run `ai_top_drivers` on a tiny table | Stay on the plain SQL ranking |
| Can we create a Databricks App and add resources to it? | Create the hello-world template | Run the server on a laptop with a personal token against the same warehouse |
| Can we create a pipeline? | Jobs & Pipelines | Run the SQL files from a notebook |
| Is Genie available? | Sidebar | Drop the free-text upgrade |
| GPU compute and internet from notebooks? | Start a GPU notebook, `pip install transformers` | Skip the video-model stretch |

## 10. What to cut, in order

Drop from the top when time runs short. Each line can go without breaking the ones below it.

1. Video model on real clips
2. Agent Bricks agent, Genie question box
3. Second incident (compressed air)
4. `ai_forecast` (use the SQL trend)
5. Live model call for the case text (use the stored one)
6. Approval write (keep it in the browser)

**The floor**, below which we show the simulation and say so: a Databricks App whose map reads station state from Delta tables, tickets read by `ai_extract`, and the suspect ranking computed in SQL. Those three cover "AI on Databricks", all four data sources and root cause.

**Main risks**

- *A feature we planned on is not enabled.* Every AI piece has a plain-SQL or plain-model fallback (section 2), and the checks happen at 10:00, not at 14:00.
- *Wiring the front end takes longer than building the tables.* The switch in `store.ts` is done and tested against fake JSON before Tuesday.
- *Slow queries make the map stutter.* Small pre-aggregated gold tables, a two-second cache, and easing between snapshots. We have not measured query times in the hackathon workspace.
- *The demo depends on the network.* Backup recording at 14:30, and `?source=sim`.

## 11. Questions to ask before Tuesday

For `@2Hero` and Diggibyte, in addition to those in the team brief:

- May we bring prepared code, SQL and a data generator?
- What exactly is submitted at 15:45: a link, a video, slides? Can the jury open a Databricks App, or do we present from our laptop?
- Which catalog and schema is ours, and can we create an app and a pipeline in the workspace?
- Are the *Predictive AI Functions* preview and Unity Gateway models switched on? Which region is the workspace in?
- Is there any GPU compute?

## 12. After the MVP

The MVP swaps the simulation for tables. Each remaining step swaps one generated source for a real one, without changing the screen:

| Now (MVP) | Next |
|---|---|
| Generated MES, ERP and CRM tables | Lakeflow Connect reading the real systems as they change |
| Replay clock | Events appended as they happen with Zerobus Ingest; pipeline running continuously |
| Generated camera verdicts | V-JEPA 2 on a GPU serving endpoint, one small head per station registered in Unity Catalog |
| Approvals in a Delta table | Lakebase (Postgres) for case state, synced back to Delta for audit |
| One prompt in the server | An Agent Bricks agent with tools, memory and MLflow tracing |
| No memory of past cases | AI Search over past 8D reports |
| Files copied by hand | Declarative Automation Bundles, so a new plant is one deploy |

This is the same design the Architecture page in the app draws.
