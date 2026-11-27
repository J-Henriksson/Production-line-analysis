<div align="center">

<img src="docs/mark.svg" width="72" alt="Inspektor mark: a ring with one small flaw on it" />

<h1>Inspektor</h1>

<h3>Video-native quality intelligence for the factory floor</h3>

<p>
Every machine gets a camera and a video model, and reports its own health.<br/>
All of it sits on one map you can zoom, from the supply chain down to a single spindle.<br/>
When quality starts to slip, the map shows where, what it will hit next, and why.<br/>
Because a small flaw at one station never stays at that station.
</p>

<p>
<img alt="Status: clickable prototype" src="https://img.shields.io/badge/status-clickable%20prototype-c8201a?labelColor=15191c" />
<img alt="Built for Databricks" src="https://img.shields.io/badge/built%20for-Databricks-ff3621?logo=databricks&logoColor=white&labelColor=15191c" />
<img alt="React 19" src="https://img.shields.io/badge/React-19-61dafb?logo=react&logoColor=white&labelColor=15191c" />
<img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white&labelColor=15191c" />
<img alt="Vite" src="https://img.shields.io/badge/Vite-8-0b7a4f?logo=vite&logoColor=white&labelColor=15191c" />
</p>

<img src="docs/shots/demo.gif" width="100%" alt="Animated walkthrough: supply chain, plant, a flaw spreading downstream, zooming into one machine, the ripple view, the case file" />

<sub>One continuous take: supply chain → plant → a flaw spreading hall to hall → zooming into the machine that shows it → ripple view → case file.</sub>

</div>

<br/>

> [!NOTE]
> **This is a front-end prototype.** It was built for the Diggibyte × Databricks *AI Business Value Hackathon* (track: Manufacturing Quality Detective). The plant, the model scores and the detective's answers are simulated in the browser, the camera pictures are stock factory footage, and the company — *Fjällström Pumps AB, Västerås Plant 2* — is fictional. This README describes the product the prototype is the front end for. [What's real and what's simulated](#whats-real-and-whats-simulated) is spelled out below.

## Contents

- [Why this exists](#why-this-exists)
- [Mission](#mission)
- [One map, four altitudes](#one-map-four-altitudes)
- [Two signals per machine](#two-signals-per-machine)
- [What quality costs, at every level](#what-quality-costs-at-every-level)
- [Every node is a camera with a model behind it](#every-node-is-a-camera-with-a-model-behind-it)
- [When confidence dips, the map reacts](#when-confidence-dips-the-map-reacts)
- [One flaw, the whole plant](#one-flaw-the-whole-plant)
- [From alert to root cause](#from-alert-to-root-cause)
- [Intended effect](#intended-effect)
- [How easily it applies to a real plant](#how-easily-it-applies-to-a-real-plant)
- [Try it](#try-it)
- [What's real and what's simulated](#whats-real-and-whats-simulated)

## Why this exists

Manufacturers already collect production, machine, quality and customer-support data. Defects are still found late, and usually by the wrong person: an end-of-line tester, a service technician, or the customer.

- Manufacturers often spot a quality issue only once similar warranty claims have piled up, when containing it is already expensive ([McKinsey][mck-auto]).
- 85% of automotive manufacturers are still early or midway in pulling their quality data together, and only 18% use AI in production to predict issues ([McKinsey][mck-auto]).
- Industrial companies that added AI to their usual quality tools have cut warranty costs by up to 30% ([McKinsey][mck-warranty]).
- One vendor in this space puts the cost of poor quality at up to 10% of annual revenue ([Axion][axion]). Treat that as an upper bound.

Our fictional pump maker shows what "found late" looks like. A lot of shaft seals arrives slightly softer than usual. It is still inside tolerance, so it passes incoming inspection. On the seal press, those seals seat a fraction of a millimetre off-axis. Nobody sees it. Three weeks later, support has 17 leakage tickets in three languages, and 1,180 pumps carrying those seals are already in the field.

Every signal needed to stop that existed on day one. It sat in four systems that never talk to each other, and the earliest one, what a camera over the seal press could have seen, wasn't being watched at all.

## Mission

> **Make the quality of every process in a plant visible on one live map, and connect what the cameras see to what the customers report.**

A quality lead should be able to do three things from one screen:

1. **See it.** One look at the plant says which floor is healthy and which isn't.
2. **See it coming.** Get warned before a threshold is crossed, and see what sits downstream of the problem.
3. **Know why.** Follow the evidence from a customer complaint back to its root cause, then approve the fix.

## One map, four altitudes

The whole interface is one drawing of the factory. Scrolling does not switch screens; it changes how much of the same drawing is spelled out. Zoom in to check a part, zoom out to see what it is connected to.

<table>
<tr>
<td width="25%"><img src="docs/shots/chain.jpg" alt="Supply-chain altitude: suppliers on the way in, customers on the way out, the plant as eight blocks" /></td>
<td width="25%"><img src="docs/shots/plant-nominal.jpg" alt="Plant altitude: eight halls with every machine and conveyor" /></td>
<td width="25%"><img src="docs/shots/floor-assembly.jpg" alt="Line altitude: the assembly hall with its stations, names and readings" /></td>
<td width="25%"><img src="docs/shots/machine.jpg" alt="Machine altitude: the seal press with its live camera, product reading and machine components" /></td>
</tr>
<tr>
<td align="center"><b>Supply chain</b><br/><sub>who feeds the plant, who it ships to</sub></td>
<td align="center"><b>Plant</b><br/><sub>halls and what flows between them</sub></td>
<td align="center"><b>Line</b><br/><sub>stations and conveyors</sub></td>
<td align="center"><b>Machine</b><br/><sub>camera, product, components</sub></td>
</tr>
</table>

- **Supply chain.** Five suppliers on the way in, four customer groups on the way out, the plant as eight blocks. A flaw that started at a supplier is marked all the way back to that supplier; one that reached the field is marked out to the customers who have it.
- **Plant.** Eight halls, 40 machines, every conveyor between them. Each hall carries what it has lost today and its quality index. Line weight is what one part is worth at that point. Dotted lines are utilities: compressed air, coolant, cooling water. Hover a machine and everything it feeds stays inked while the rest steps back.
- **Line.** Scroll in or click a hall. Equipment footprints, station names, both readings and the value of a part at each station appear. Squares are process steps; diamonds are inspection gates.
- **Machine.** Keep scrolling. Above the conveyor: the machine's camera, playing live in place on the drawing, and what the model says about the product. Below it: the machine's own health, OEE and component readings.

A caption along the top of the map says how to read the level you are at, with a live money line under it. The ladder at the bottom right jumps between levels. `Esc` steps back up one level.

A healthy plant has no colour on it at all. Colour is reserved: red is a flaw that has landed, amber is where it will go next, blue is a predicted breach, green is money kept. The app opens in dark mode; `T` (or the button in the top bar) switches to the light scheme, and the choice is remembered.

<p align="center">
<img src="docs/shots/light.jpg" width="100%" alt="The same plant view in light mode" />
<br/><sub>Light mode: the same scheme on machine-enclosure grey.</sub>
</p>

<p align="center">
<img src="docs/shots/plant-nominal.jpg" width="100%" alt="Plant view with all eight halls nominal" />
<br/><sub>The plant on a good day: eight halls, 40 machines, 37 cameras, nothing in colour.</sub>
</p>

### On a phone

The same map works by touch: pinch to move between altitudes, drag to pan. The side rail becomes a bar under the map with the three headline figures; tap it for the full panel. Tapping a machine travels to it, and its sheet opens full-screen from there.

<p align="center">
<img src="docs/shots/phone.jpg" width="100%" alt="Four phone screens: the whole plant, the panel opened during an incident, a machine with its live camera, and the full station sheet" />
</p>

### The plant is laid out the way real ones are

The fictional pump plant borrows its structure from how the Nordic manufacturers behind this challenge build things: goods in and incoming inspection; **parallel machining lines per component** (housings on one, shafts on another, the way an engine plant runs separate block and crankshaft lines); heat and surface treatment; a **sub-assembly shop** (motors) feeding a takt-driven main line at a marriage point; **end-of-line test cells with a rework loop**; dispatch. Utilities sit in the middle and serve all of it, which is why one clogged compressor filter can show up in five machines at once.

## Two signals per machine

Every station mark on the map is a square with a dot in it. The **square is the machine**; the **dot is the product it makes**. They are tracked separately because they fail separately, and which one moves first says what kind of problem it is.

<table>
<tr>
<td width="50%"><img src="docs/shots/machine.jpg" alt="Seal press: product reading in red, machine health normal" /></td>
<td width="50%"><img src="docs/shots/air-machine.jpg" alt="Torque station: machine health in red, air supply low, product reading following" /></td>
</tr>
<tr>
<td align="center"><b>Product bad, machine fine</b><br/><sub>Seal press: confidence 0.73, health 97 %. Look upstream, at the material.</sub></td>
<td align="center"><b>Machine first, product follows</b><br/><sub>Torque station: air supply 6.0 bar, health 78 %. Look at what the machine depends on.</sub></td>
</tr>
</table>

- **Product quality** comes from the camera: a confidence score per clip against an alert threshold, with a forecast.
- **Machine health** comes from the machine: a condition index, OEE (availability × performance × quality) and four component readings per machine type, such as spindle vibration, press force, air supply or zone temperature.
- **Utilities** are machines with no product of their own. They have no dot, only a frame, and a fault in one reaches every machine that draws on it.

<p align="center">
<img src="docs/shots/air.jpg" width="100%" alt="Plant view: a compressor fault in Utilities reaching five machines in Assembly along the air line" />
<br/><sub>Scenario 4: a clogging intake filter on the compressor. No machine in Assembly is faulty; they share a supply.</sub>
</p>

## What quality costs, at every level

Quality control is not one station; it is a chain of chances to catch something, and each chance is more expensive than the last. The map shows that in money at every altitude.

<p align="center">
<img src="docs/shots/plant-propagated.jpg" width="100%" alt="Plant view during the seal incident: quality index and money saved in the rail, SEK 1.92M at risk, thick lines downstream, losses per hall" />
</p>

- **Two headline figures lead the rail:** the **plant quality index**, and **SEK saved through quality control**. Saved is a running total: every flaw a station catches is credited with the work that would otherwise have been built on top of it, and an incident stopped by an approved fix adds its full exposure. Under them: SEK **at risk right now** (climbing as a flaw reaches each stop) and **lost today** (scrap, rework and machines running below par, counted where each defect is found).
- **Line weight is value.** A housing casting arrives worth SEK 310; machined and coated it is worth SEK 1,000; a finished, tested, packed pump is worth SEK 3,840. Conveyors are drawn thicker as the part on them gains value, so you can see why the same flaw costs more the further it rides.
- **Gates are diamonds.** Incoming QC, the CMM, coating inspection, motor test and the end-of-line tests exist to stop flaws rather than add value. In the seal incident the first gate passes the lot because nothing is out of spec. That one miss is what the rest of the map then shows.
- **Each altitude has its own money reading.** Supply chain: what an open flaw has put at risk, on the supplier it came from. Plant: SEK lost per hall today. Line: what a part is worth at each station. Machine: what catching a flaw there costs against what it becomes.

Defects are priced at half the value of the part where they are found (the rest is recovered by rework). A catch is credited with half the value the part would still have gained by the end of the line. At-risk money is each stop's suspect units at their value there, scaled to the incident's full exposure. The year-to-date saved figure starts from a seeded SEK 14.18 M. All of it is simulated, like everything else here.

## Every node is a camera with a model behind it

<p align="center">
<img src="docs/shots/camera-wall.jpg" width="100%" alt="Six line cameras with the model view drawn on top" />
<br/><sub>Six of the 37 line cameras. Top row: three stations below threshold. Bottom row: three running normally. The footage is stock video standing in for the plant's cameras.</sub>
</p>

Each station runs a video classifier over short clips from its camera. The prototype is designed around [V-JEPA 2][vjepa2], Meta's self-supervised video model, with a small classification head per station. Opening a node shows everything that model knows:

<p align="center">
<img src="docs/shots/station-live.jpg" width="100%" alt="Seal Press S3 station panel with the line camera, model view, confidence figures and the confidence chart crossing the threshold" />
</p>

- **Line camera** with the detection drawn on the frame. At machine altitude the same camera plays in place on the map. *Use my camera* runs the same overlay on your own device's camera.
- **Model view**: the patches of the picture that differ most from what the previous frames predicted. In the prototype this is computed from the actual pixels, 32 × 18 patches per frame, so it follows whatever the camera sees.
- **Prediction error** per frame, as a running trace under the picture.
- **3D model**: an orbitable model of the station and the camera's field of view. Its work surface carries the procedural scene the detections are drawn on.
- **Quality confidence**, live, against the alert threshold, with a forecast of where the trend is heading.
- **Defect classes** with a probability for each.
- **Machine**: health, OEE with its three factors, and the component readings.
- **What this station touches**: how many stations and halls a flaw starting here can reach, and the stations directly upstream and downstream with their current confidence.
- **Model card**: backbone, head, registry path, serving endpoint and the lineage table.

<details>
<summary><b>See the full station panel</b> (finding, reach, defect classes, model card) and the 3D model</summary>
<br/>
<p align="center">
<img src="docs/shots/station-drawer.jpg" width="460" alt="Full station panel for Seal Press S3" />
<img src="docs/shots/station-3d.jpg" width="460" alt="3D model of the seal press with the camera and its field of view" />
</p>
</details>

### Why a video model, and why this kind

- **It watches clips, not single frames.** Some defects only show in motion: chatter on a lathe, a robot placement drifting, a seal going in crooked as the press comes down.
- **The backbone learns without labels and stays frozen.** A new station needs a small head and a few hundred labelled clips, not a defect library built up over months. The demo's model card assumes 312 clips per station.
- **Prediction error is a signal in its own right.** A scene that doesn't look like normal production raises the prediction error even when nobody has given that defect a name yet.

## When confidence dips, the map reacts

<table>
<tr>
<td width="33%"><img src="docs/shots/plant-predicted.jpg" alt="Plant view with a predicted breach on Seal Press S3" /></td>
<td width="33%"><img src="docs/shots/plant-alert.jpg" alt="Plant view with Assembly in alert and two downstream halls at risk" /></td>
<td width="33%"><img src="docs/shots/plant-propagated.jpg" alt="Plant view with the problem confirmed in Test and Validation" /></td>
</tr>
<tr>
<td align="center"><b>1 · Predicted</b><br/><sub>the trend will cross the threshold</sub></td>
<td align="center"><b>2 · Below threshold</b><br/><sub>red at the source, amber downstream</sub></td>
<td align="center"><b>3 · Confirmed downstream</b><br/><sub>the leak test starts failing</sub></td>
</tr>
</table>

1. **Predicted (blue).** Confidence on Seal Press S3 is still above the threshold but trending toward it. Inspektor says so ahead of time; in this run, several minutes ahead.
2. **Below threshold (red).** S3 crosses 0.80. The station turns red and its hall is outlined in red. An event is logged, the incident opens in the left rail, and the at-risk figure in the ledger starts to climb.
3. **Exposed downstream (amber).** Every station fed by S3 is flagged before it shows a problem of its own. Shortly after, the leak test in the next hall confirms it and turns red too.

<p align="center">
<img src="docs/shots/plant-alert.jpg" width="100%" alt="Plant view: Assembly and Test below threshold, Dispatch exposed, the route of the flaw marked back to the supplier lot" />
<br/><sub>One bad station in Assembly. Everything downstream is flagged as exposed before it has produced a single bad reading, and the route of the flaw is marked on the plan like a highlighter, back to the supplier lot it came from.</sub>
</p>

The threshold is one slider in the top bar. Move it and every node on the map re-evaluates.

The same view scales to a bad day. Here three unrelated incidents are running at once: spindle wear on a lathe in Machining, an air-pressure sag from Utilities, and the seal problem in Assembly.

<p align="center">
<img src="docs/shots/multi-incident.jpg" width="100%" alt="Plant view with three simultaneous incidents across five halls" />
</p>

## One flaw, the whole plant

This is the part of the product we care most about. A flaw is small where it starts and expensive where it ends, and what turns one into the other is the way a plant is connected.

In the demo the cause is a seal lot that is 2 Shore A softer than usual. It is inside tolerance, so incoming QC passes it. Then:

| | Where | What the flaw does there | When |
|---|---|---|---|
| 1 | Supplier lot SL-2291 | Seals 2 Shore A soft, still inside 70 ± 3 | day 0 |
| 2 | Seal & O-ring QC | Measures 68 Shore A and passes. Nothing is out of spec | +0 min |
| 3 | Seal Press S3 | Seats 0.3–0.5 mm off-axis in 23 % of cycles | +9 min |
| 4 | Hydrostatic Leak Test | Failures go from 2.6 % to 11.8 % | +38 min |
| 5 | Rework Cell | Queue builds; the cell runs at 180 % of capacity | +52 min |
| 6 | Impeller Mount Robot | Reworked pumps re-enter and take 14 % of assembly takt | +1 h 10 |
| 7 | Outbound Dock | Release rate down 9 %, two orders slip a day | +3 h |
| 8 | Customers | 1,180 pumps shipped, 17 leakage cases in 21 days | weeks |

The left rail lists these stops in order as they happen, and the same route is marked on the plant. The **Ripple** page puts the whole thing on one screen:

<p align="center">
<img src="docs/shots/ripple.jpg" width="100%" alt="Ripple page: plant seismograph with the flaw stepping from station to station, and the cost of stopping it at each stage" />
</p>

- **Plant seismograph.** One row per machine in the order parts move through the plant, time running left to right. Red is the product drifting from its own normal; the ink line under it is the machine doing the same. A spreading flaw reads as a stain stepping down the page. The black line joins the moments it landed at each station. To the right of *now*, hatching marks the stations that are exposed but not yet reached.
- **The same flaw, four prices.** What it costs per unit to stop it at each stage: SEK 9 at the dock, SEK 140 at the press, SEK 620 at leak test, SEK 1,800 in the field. That is 200× between the first place it could be caught and the last.
- **Where a flaw would spread furthest.** Every station ranked by how much of the plant sits downstream of it. The same thing is available on the map: hover any station to see what it feeds.

<p align="center">
<img src="docs/shots/hover-reach.jpg" width="100%" alt="Hovering a station on the plant view inks everything it feeds downstream" />
<br/><sub>Hovering one mill in Machining: 20 machines in four more halls, then the customer.</sub>
</p>

## From alert to root cause

An alert says something is wrong. The detective says why, using data the plant already has.

**The route** is drawn on the map as soon as the incident opens, with a numbered note at each stop. Read backwards it is the evidence path: 17 leakage cases in the field → serial numbers → batches → leak-test failures at 4.5× baseline → the off-axis seal on S3 → an incoming inspection that passed at the edge of tolerance → supplier lot SL-2291.

<p align="center">
<img src="docs/shots/route.jpg" width="100%" alt="The route of the flaw across the plant, with numbered notes from the supplier lot to the customer" />
</p>

**Open case** gives the case file. It has the route, the suspects ranked against each other, and the evidence, where every claim names the table it came from. It also shows the impact in units and SEK, and a list of recommended actions with owners. Nothing is dispatched until a person approves it. A question box takes follow-ups.

<p align="center">
<img src="docs/shots/case-file.jpg" width="100%" alt="Case file with the route, ranked suspects, evidence, impact, recommended actions and a question box" />
</p>

**Customer signals** are part of the same graph. Support tickets are translated, tagged with a symptom, and linked from serial number to batch to supplier lot. That is how 15 of the 17 leakage complaints end up attached to this incident.

<p align="center">
<img src="docs/shots/customer-signals.jpg" width="100%" alt="Customer and field signals panel with translated support cases linked to the incident" />
</p>

**Approve** closes the loop. The actions go out with an audit-trail entry, S3 recovers, the plant goes back to calm, and the at-risk money is added to *saved through quality control*.

<p align="center">
<img src="docs/shots/recovered.jpg" width="100%" alt="Plant view back to nominal after approval, with SEK 2.38M exposure avoided" />
</p>

## Intended effect

| | Today | With Inspektor |
|---|---|---|
| **Where a defect is first seen** | At end-of-line test, or by the customer | At the station that causes it |
| **When** | After the fact, often once warranty claims pile up | Before the threshold is crossed |
| **How far it has spread** | Unknown until someone traces serial numbers by hand | Counted: units in WIP, units in the field, exposure in SEK |
| **Root cause** | A cross-functional hunt through MES, ERP, CRM and spreadsheets | Ranked hypotheses, each with its evidence and source table |
| **Support tickets** | A separate queue, in several languages | Translated, tagged and linked to the lot that caused them |
| **The fix** | Emails and meetings | A list of actions with owners, approved in one click and logged |

In the demo scenario this adds up to **SEK 2.38M** of warranty and scrap exposure avoided on a single incident. That figure is fictional, like the company. It shows how the product reports value: in money, per incident, on the same screen as the alert.

## How easily it applies to a real plant

**1. A plant is a config file.** The whole demo plant — eight halls, 40 machines, the conveyors and utility lines between them — is described as data in [`src/data/plant.ts`](src/data/plant.ts). A station is one entry and a conveyor is one line:

```ts
// a station: where it is, what it makes, what the model can call out (trimmed)
{ id: 'D2', hall: 'D', name: 'Seal Press S3', code: 'S3', kind: 'press', part: 'seal',
  x: 330, y: 110, baseline: 0.971, uph: 88,
  classes: ['ok', 'seal_misaligned', 'lip_fold', 'seal_missing'] }

// a link: what feeds what
{ from: 'D1', to: 'D2' }
```

Risk propagation, the plant-level rollup and the trace all follow from those links. Nothing about the map is specific to pumps.

**2. It needs a camera, not an integration project.** The visual signal comes from a standard camera pointed at the process. Machine telemetry and MES data make the detective smarter, but the map is useful before any of that is connected.

**3. A few hundred clips per station.** One frozen video backbone is shared by every camera. Each new station adds a small head trained on a short set of labelled clips. The surprise score works from day one, before any labels exist.

**4. It runs where the data already lives.** The design target is the manufacturer's own Databricks workspace, under Unity Catalog, so production and customer data are never copied to an outside system.

**5. Start with one node.** One camera on your worst process is already a product. Add stations as you go and the map grows with them.

The prototype has an **Architecture** page that draws this design box by box. Click a box for its role; while a flaw is live, its path through the system lights up, and after approval so does the write-back to MES, ERP and CRM.

<p align="center">
<img src="docs/shots/architecture.jpg" width="100%" alt="Architecture page: cameras and systems of record feeding a governed lakehouse, a ripple engine and detective agent, and a human approval step before write-back" />
</p>

In short:

```mermaid
flowchart LR
  subgraph floor["Factory floor"]
    cam["Cameras<br/>one per critical process"]
    mach["Machines<br/>telemetry"]
  end
  biz["MES · ERP · CRM"]
  subgraph dbx["The manufacturer's Databricks workspace"]
    enc["Video encoder<br/>frozen, shared"]
    probe["Per-station head<br/>classes + surprise"]
    uc[("Unity Catalog<br/>vision · MES · ERP · CRM · IoT")]
    agent["Detective agent"]
  end
  ui["Inspektor<br/>Plant · Ripple · Case files"]
  human["Quality lead<br/>approves actions"]
  cam --> enc --> probe --> uc
  mach --> uc
  biz --> uc
  probe --> ui
  uc --> agent --> ui
  ui --> human
```

| What you see in the prototype | What backs it in production |
|---|---|
| A camera node and its confidence score | Video encoder plus per-station head on Model Serving; inference events land in a Delta table |
| The plant and floor map | The same config, generated from the line layout or MES routing |
| Evidence and the route of a flaw | Joins across vision, MES, ERP, CRM and telemetry tables in Unity Catalog, with lineage |
| The Ripple page | A job that walks the genealogy graph (serial → batch → lot, machine, shift → customer) downstream from a drifting station |
| The detective and its chat | An agent on Databricks (Agent Bricks or Databricks Apps) grounded in those tables |
| Translated, tagged support cases | AI Functions over the CRM table |
| Approve actions | A human approval step with an audit trail and a pre-filled 8D report |

### Beyond pumps, and beyond the factory

The pattern is a process map, a model per node, a threshold, and propagation along the links. It doesn't depend on what the product is. A food-packaging line, an electronics assembly cell, a paint shop and a warehouse sorting line are all processes you can point a camera at.

It also reaches customer service. When a ticket comes in, the agent handling it can see which lot the unit came from and whether there is already an open incident on it, instead of treating the complaint as a one-off.

## Try it

**Live:** https://j-henriksson.github.io/Production-line-analysis-/

Or run it locally:

```bash
npm install
npm run dev        # http://localhost:5291
npm run build      # static bundle in dist/
```

### Three-minute demo

1. **Load the page.** The plant comes up calm, nothing at risk. Scroll out to the supply chain and back. Hover a station in Hall A to show how much of the plant it feeds.
2. **Wait about 18 seconds.** Seal Press S3 gets a blue *breach predicted* chip, then turns red. Amber spreads downstream, and the route of the flaw is marked back to the supplier lot.
3. **Read the rail.** The cause is a seal lot that passed incoming QC. Nothing was out of spec.
4. **Scroll into Seal Press S3.** The camera plays on the machine: product in red, machine health normal, so the cause is the material. Click it for the full sheet and the **3D model**.
5. **Ripple view.** The stain stepping down the page, then the price ladder: 200× between the dock and the field.
6. **Open case.** Walk through the evidence and the SEK 2.38M exposure, then **Approve**. S3 recovers and "Exposure avoided" goes up.
7. **Architecture.** The same flaw's path through the system, and the write-back after approval.

| Key | Action |
|---|---|
| `1` `2` `3` `4` | Trigger an incident: seal, spindle, oven, compressed air |
| `D` | Open the scenarios panel |
| `R` | Reset |
| `F` | Fit the whole plant |
| `Esc` | Close the sheet, then step up one altitude |
| `T` | Switch between light and dark mode |

URL flag: `?auto=0` stops the seal incident from starting by itself.

### Where to change things

| File | What it holds |
|---|---|
| [`src/data/plant.ts`](src/data/plant.ts) | Company name, halls, machines, conveyors, utility lines, suppliers and customers, component readings per machine type |
| [`src/data/scenarios.ts`](src/data/scenarios.ts) | Incidents: which stations they hit, the ripple steps, the cost ladder, evidence, actions, answers, support cases |
| [`src/data/feeds.ts`](src/data/feeds.ts) | Which camera clip each station plays |
| [`src/data/architecture.ts`](src/data/architecture.ts) | Boxes, arrows and tables on the Architecture page |
| [`src/sim/store.ts`](src/sim/store.ts) | The simulation: product confidence, machine health, OEE, forecasts, downstream exposure |
| [`src/sim/ripple.ts`](src/sim/ripple.ts) | Step states, routes along the conveyors, reach figures |
| [`src/map/`](src/map) | The plant drawing, the camera and its four altitudes, the in-place machine camera |
| [`src/video/CameraFeed.tsx`](src/video/CameraFeed.tsx) | Line camera and the overlay computed from its pixels |
| [`src/video/StationTwin.tsx`](src/video/StationTwin.tsx), [`scenes.ts`](src/video/scenes.ts) | 3D station model and its procedural work surface |
| [`src/pages/`](src/pages) | Ripple and Architecture |
| [`src/panels/`](src/panels) | Rail, station panel, case file, customer signals |
| [`src/styles.css`](src/styles.css) | The whole visual language; dark (default) and light are two token blocks at the top |

## What's real and what's simulated

| Piece | In this repo |
|---|---|
| Map, zoom levels, station panel, ripple view, case file, architecture page | Built and interactive |
| Camera feeds | Stock factory footage, 15 clips ([sources and licences](public/feeds/CREDITS.md)), or your device's camera. The patch map is computed live from the pixels; the defect label, and the pull toward the part while an incident is running, are scripted |
| 3D station models | Built in the browser; the work surface is a procedural scene, six types |
| Model scores, machine health and forecasts | Simulated in the browser, driven by four scripted incidents |
| Evidence, hypotheses, chat answers, SEK figures | Scripted demo data |
| Databricks | Table and model names follow a Unity Catalog layout, and the Architecture page is a reference design; no workspace is connected |

The next step is to replace the simulation with one real camera stream and one real model, and keep everything else as it is.

---

<sub>Built for the Diggibyte × Databricks AI Business Value Hackathon, December 2026. Background, market research and sources are in the <a href="hackathon-brief-manufacturing-quality-detective.md">team brief</a>.</sub>

[mck-auto]: https://www.mckinsey.com/industries/automotive-and-assembly/our-insights/how-ai-is-transforming-automotive-quality-operations
[mck-warranty]: https://www.mckinsey.com/business-functions/operations/our-insights/transforming-quality-and-warranty-through-advanced-analytics
[axion]: https://siliconangle.com/2024/03/12/ai-startup-axion-ray-raises-17-5m-enhance-technical-issue-detection-manufacturers/
[vjepa2]: https://github.com/facebookresearch/vjepa2
