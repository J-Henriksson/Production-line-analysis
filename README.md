<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/mark-dark.svg" />
  <img src="docs/mark.svg" width="72" alt="Inspektor mark: a ring with one small flaw on it" />
</picture>

<h1>Inspektor</h1>

<h3>Video-native quality intelligence for the factory floor</h3>

<p>
<a href="https://diggibyte.com/ai-business-value-hackathon/"><img alt="Winner of the Databricks &amp; Diggibyte AI Business Value Hackathon 2026" src="https://img.shields.io/badge/%F0%9F%8F%86%20Winner-Databricks%20%26%20Diggibyte%20AI%20Business%20Value%20Hackathon%202026-f2b705?style=for-the-badge&labelColor=15191c" /></a>
</p>

<p>
Every machine gets a camera and a video model, and reports its own health.<br/>
All of it sits on one map you can zoom, from the supply chain down to a single spindle.<br/>
When quality starts to slip, the map shows where, what it will hit next, why, and what it is costing.<br/>
Because a small flaw at one station never stays at that station.
</p>

<p>
<b><a href="https://j-henriksson.github.io/Production-line-analysis-/">Open the live app</a></b>
&nbsp;·&nbsp;
<a href="https://j-henriksson.github.io/Production-line-analysis-/?demo">Let it demo itself</a>
&nbsp;·&nbsp;
<a href="docs/guide.md">Read the full guide</a>
</p>

<p>
<img alt="Built on Databricks" src="https://img.shields.io/badge/built%20on-Databricks-ff3621?logo=databricks&logoColor=white&labelColor=15191c" />
<img alt="React 19" src="https://img.shields.io/badge/React-19-61dafb?logo=react&logoColor=white&labelColor=15191c" />
<img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white&labelColor=15191c" />
<img alt="Vite" src="https://img.shields.io/badge/Vite-8-0b7a4f?logo=vite&logoColor=white&labelColor=15191c" />
</p>

<img src="docs/shots/demo.gif" width="100%" alt="Animated walkthrough: supply chain, plant, a flaw spreading downstream, zooming into one machine, the ripple view, the case file" />

<sub>One continuous take: supply chain → plant → a flaw spreading hall to hall → zooming into the machine that shows it → ripple view → case file.</sub>

<br/>

<a href="#the-problem">The problem</a> ·
<a href="#what-inspektor-does">What it does</a> ·
<a href="#around-the-map">Around the map</a> ·
<a href="#built-on-databricks">Built on Databricks</a> ·
<a href="#try-it">Try it</a> ·
<a href="#the-hackathon">The hackathon</a>

</div>

## The problem

Manufacturers already collect production, machine, quality and customer-support data. Defects are still found late, and usually by the wrong person: an end-of-line tester, a service technician, or the customer.

Here is what that looks like at a pump maker. A lot of shaft seals arrives slightly softer than usual. It is still inside tolerance, so it passes incoming inspection. On the seal press, those seals seat a fraction of a millimetre off-axis, and nobody sees it. Three weeks later:

| 17 | 15 | 1,180 | 0 |
|:---:|:---:|:---:|:---:|
| leakage complaints, in several languages | of them traced to seals from one supplier | pumps with those seals already in the field | seals out of spec at incoming inspection |

Every signal needed to stop that existed on day one. It sat in four systems that never talk to each other, and the earliest one, what a camera over the seal press could have seen, wasn't being watched at all.

Late is what makes it expensive. The same flaw, priced per pump at each place it could have been caught:

| Incoming dock | Seal press | Leak test | The field |
|:---:|:---:|:---:|:---:|
| SEK 9 | SEK 140 | SEK 620 | SEK 1,800 |

That is 200× between the first chance and the last. It is not only pumps:

- Manufacturers often spot a quality issue only once similar warranty claims have piled up, when containing it is already expensive ([McKinsey][mck-auto]).
- 85% of automotive manufacturers are still early or midway in pulling their quality data together, and only 18% use AI in production to predict issues ([McKinsey][mck-auto]).
- Industrial companies that added AI to their usual quality tools have cut warranty costs by up to 30% ([McKinsey][mck-warranty]).

## What Inspektor does

> **Make the quality of every process in a plant visible on one live map, show how a problem at one point reaches the rest, and connect what the cameras see to what the customers report.**

A quality lead can do four things from one screen:

1. **See it.** One look at the plant says which hall is healthy and which isn't, for the product and for the machines.
2. **See it coming.** A warning before a threshold is crossed, with everything downstream of the problem flagged before it produces a bad reading of its own.
3. **Know why.** The evidence from a customer complaint back to its root cause, every claim naming the table it came from, and a fix to approve.
4. **Know what it is worth.** What is at risk right now, what has been lost today, and what quality control has saved, in SEK.

### One map, four altitudes

The whole interface is one drawing of the factory. Scrolling does not switch screens; it changes how much of the same drawing is spelled out.

<table>
<tr>
<td width="25%"><img src="docs/shots/chain.jpg" alt="Supply-chain altitude: suppliers on the way in, customers on the way out, the plant as eight blocks" /></td>
<td width="25%"><img src="docs/shots/plant-nominal.jpg" alt="Plant altitude: eight halls with every machine and conveyor" /></td>
<td width="25%"><img src="docs/shots/floor-assembly.jpg" alt="Line altitude: the assembly hall with its stations, names and readings" /></td>
<td width="25%"><img src="docs/shots/machine.jpg" alt="Machine altitude: the seal press with its live camera, product reading and machine components" /></td>
</tr>
<tr>
<td align="center"><b>Supply chain</b><br/><sub>who feeds the plant, who it ships to</sub></td>
<td align="center"><b>Plant</b><br/><sub>eight halls and what flows between them</sub></td>
<td align="center"><b>Line</b><br/><sub>one hall, every machine with its picture</sub></td>
<td align="center"><b>Machine</b><br/><sub>camera, product, components</sub></td>
</tr>
</table>

A healthy plant has no colour on it at all. Colour is reserved: **red** is a flaw that has landed, **amber** is where it will go next, **blue** is a predicted breach, **green** is money kept.

### When quality slips, the map reacts

<table>
<tr>
<td width="33%"><img src="docs/shots/plant-predicted.jpg" alt="Plant view with a predicted breach on Seal Press S3" /></td>
<td width="33%"><img src="docs/shots/plant-alert.jpg" alt="Plant view with Assembly in alert and two downstream halls at risk" /></td>
<td width="33%"><img src="docs/shots/plant-propagated.jpg" alt="Plant view with the problem confirmed in Test and Validation" /></td>
</tr>
<tr>
<td align="center"><b>1 · Predicted</b><br/><sub>the trend will cross the threshold, minutes ahead</sub></td>
<td align="center"><b>2 · Below threshold</b><br/><sub>red at the source, amber on everything it feeds</sub></td>
<td align="center"><b>3 · Confirmed downstream</b><br/><sub>the leak test starts failing, the money at risk climbs</sub></td>
</tr>
</table>

### One flaw, the whole plant

A flaw is small where it starts and expensive where it ends, and what turns one into the other is the way a plant is connected. The seal lot is 2 Shore A softer than usual and inside tolerance, so incoming QC passes it. Then:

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

<p align="center">
<img src="docs/shots/ripple.jpg" width="100%" alt="Ripple page: timelines for the plant, each hall and each machine on one clock, two flaws stepping from lane to lane, and beside them the open faults ranked by what fixing each one saves" />
<br/><sub>The Ripple page: the plant, every hall and every machine on one clock, and the open faults ranked by what fixing each one saves.</sub>
</p>

Inspektor catches it at step 3, nine minutes after the lot is loaded. Approving the fix sends every action with an audit-trail entry, the press recovers, and **SEK 2.38M** of warranty and scrap exposure moves to *saved through quality control*.

## Around the map

<table>
<tr>
<td width="50%" valign="top">
<a href="docs/guide.md#every-node-is-a-camera-with-a-model-behind-it"><img src="docs/shots/station-live.jpg" alt="Seal Press S3 station sheet with the line camera, model view, confidence figures and the confidence chart crossing the threshold" /></a>
<br/><b>A camera with a model behind it</b><br/>
The live clip with the model's window on the part, confidence against the alert limit with a forecast, defect classes, machine health and OEE.
</td>
<td width="50%" valign="top">
<a href="docs/guide.md#from-alert-to-root-cause"><img src="docs/shots/detective.jpg" alt="The detective drawer: a question in plain language, Genie's answer, the result table and the SQL it wrote" /></a>
<br/><b>The detective</b><br/>
Ask about the plant in plain language. Genie writes the SQL, runs it on the warehouse, and every answer shows the query and the rows behind it.
</td>
</tr>
<tr>
<td width="50%" valign="top">
<a href="docs/guide.md#customers-every-mail-tied-to-the-line"><img src="docs/shots/customers.jpg" alt="Customers page: the inbox, a Swedish mail with its English translation and a reply drafted in Swedish, and the plant with the number of mails pointing at each station" /></a>
<br/><b>Customers</b><br/>
Every mail, in any language: translated, tied to the station it points at, and answered in the customer's own language. 17 of 52 point at one press.
</td>
<td width="50%" valign="top">
<a href="docs/guide.md#from-alert-to-root-cause"><img src="docs/shots/case-file.jpg" alt="Case file with the route, ranked suspects, evidence, impact, recommended actions and a question box" /></a>
<br/><b>The case file</b><br/>
The route of the flaw, suspects ranked against each other, the evidence, the impact in units and SEK, and actions with owners. Nothing goes out until a person approves it.
</td>
</tr>
<tr>
<td width="50%" valign="top">
<a href="docs/guide.md#inspection-plan-how-each-station-is-watched"><img src="docs/shots/plan.jpg" alt="Inspection plan page: every station with its inspection method, alert limit, defect rate, yearly cost and what the check avoids" /></a>
<br/><b>The inspection plan</b><br/>
Not every station needs a camera. A method and a limit per station, and what each incident costs without that check: SEK 13k at the press, SEK 2.12M at the customer.
</td>
<td width="50%" valign="top">
<a href="docs/guide.md#from-alert-to-root-cause"><img src="docs/shots/report.jpg" alt="Report page: the shift quality report shown as paper pages, with a contents list and a Download PDF button" /></a>
<br/><b>The shift report</b><br/>
The shift on A4: each incident with its route, cost, evidence and the actions waiting for a signature. A searchable PDF, built in the browser (<a href="docs/sample-quality-report.pdf">sample</a>).
</td>
</tr>
</table>

<p align="center">
<img src="docs/shots/phone.jpg" width="100%" alt="Four phone screens: the whole plant, the panel opened during an incident, a machine with its live camera, and the full station sheet" />
<br/><sub>The same map on a phone: pinch between altitudes, drag to pan, tap a machine to open it.</sub>
</p>

### Real footage, real detections

<table>
<tr>
<td width="50%"><img src="docs/shots/connector-inspection.gif" alt="Real conveyor footage with a missing screw and broken terminal marked by YOLOv8" /></td>
<td width="50%"><img src="docs/shots/press-motion.gif" alt="Real press footage with the moving tool edge and position tracked by OpenCV" /></td>
</tr>
<tr>
<td align="center"><b>Assembly inspection</b><br/><sub>YOLOv8 marks a missing screw and a broken terminal as connectors cross the belt</sub></td>
<td align="center"><b>Press stroke</b><br/><sub>OpenCV tracks the edge of the press tool as it moves</sub></td>
</tr>
</table>

Each check gets the method that fits it: a measurement for a known feature, a detector for a known defect, a video model where the flaw only shows in motion, and a vision-language model to explain a flag or to screen a new part before any defect photos exist. [How the methods are chosen](docs/guide.md#every-node-is-a-camera-with-a-model-behind-it).

## Built on Databricks

Inspektor runs as a Databricks App inside the workspace where the data already lives, under Unity Catalog. Production and customer data are never copied to an outside system.

```mermaid
flowchart LR
  ui["Inspektor<br/>React front end"] --> srv["App server<br/>Databricks Apps"]
  srv -- "/api/ask" --> genie["Genie<br/>writes the SQL"]
  srv -- "/api/query" --> wh["SQL warehouse<br/>with AI Functions"]
  srv -- "/api/approve" --> wh
  genie --> wh
  wh --> uc[("Unity Catalog<br/>MES · ERP · CRM · IoT · vision")]
```

| In the app | On Databricks |
|---|---|
| **The detective** | A **Genie** space over the plant's tables. It writes the SQL and runs it; the answer comes back with the query and the rows. |
| **Evidence checks** in the case file | Named queries on a **SQL warehouse**. The browser names a query from [`server/queries/`](server/queries); it never sends SQL. |
| **Customers** | **AI Functions** in plain SQL: `ai_classify` names the language and the process step a complaint points at, `ai_gen` puts it in English and drafts the reply. |
| **Approve** | One row per approved action in a **Delta** table, signed with the signed-in user. |
| **The data** | Production, machine, quality and customer tables in one **Unity Catalog** catalog, sharing the station ids on the map. |
| **Hosting** | A **Databricks App**: one dependency-free Node server ([`server/index.js`](server/index.js)) that serves the build and asks as the signed-in user, so answers stay inside what that person may read. |

> [!NOTE]
> **What is live and what is simulated.** The plant is a fictional pump maker, Fjällström Pumps AB. Its machines, confidence scores and incidents are simulated in the browser, and the cameras play stock factory clips. The detective's answers, the evidence checks and the Customers page come from Databricks: live in the Databricks App, and from results saved from it on the public build above.

The design that takes this from a simulated plant to a real one, with a shared video encoder on Model Serving and write-back to MES, ERP and CRM, is drawn out in [the guide](docs/guide.md#how-easily-it-applies-to-your-plant).

### A plant is a config file

Halls, machines, conveyors and utility lines are data in [`src/data/plant.ts`](src/data/plant.ts). A station is one entry and a conveyor is one line:

```ts
// a station: where it is, what it makes, what the model can call out (trimmed)
{ id: 'D2', hall: 'D', name: 'Seal Press S3', code: 'S3', kind: 'press', part: 'seal', equip: 'press',
  x: 440, y: 175, baseline: 0.971, health: 0.972, uph: 88,
  classes: ['ok', 'seal_misaligned', 'lip_fold', 'seal_missing'] }

// a link: what feeds what
{ from: 'D1', to: 'D2' }
```

Exposure downstream, the hall roll-ups, the route of a flaw, the line weights and the money figures all follow from those links and values. Nothing about the map is specific to pumps: a food-packaging line, an electronics cell, a paint shop and a warehouse sorting line are all processes you can point a camera at. Start with one camera on the worst process, and the map grows with every station added.

## Try it

**Live:** https://j-henriksson.github.io/Production-line-analysis-/ (dark mode by default, works on a phone)

**Hands-free:** add [`?demo`](https://j-henriksson.github.io/Production-line-analysis-/?demo) and the app plays the whole seal story by itself in about two and a half minutes. `Space` holds it, `→` moves on, `Esc` leaves it.

**Locally:**

```bash
npm install
npm run dev        # http://localhost:5291
npm run build      # static bundle in dist/
```

**With Databricks behind it:**

```bash
npm run server     # the app server on :8000, with your workspace settings in .env
npm run dev        # then open http://localhost:5291/?agent=genie
npm run deploy     # sync the folder and deploy it as a Databricks App
```

| Key | Action |
|---|---|
| `1` `2` `3` `4` | Start a scenario: seal, spindle, oven, compressed air |
| `D` | Open the scenarios panel |
| `R` | Reset |
| `F` | Fit the whole plant |
| `Esc` | Close the sheet, then step up one altitude |
| `T` | Switch between light and dark mode |

The guide has a [three-minute tour](docs/guide.md#three-minute-tour) to follow by hand.

## Project layout

React 19, TypeScript, Vite, zustand and three.js in the browser; a Node server with no dependencies on Databricks Apps.

```
src/data/     the plant as data: halls, machines, conveyors, incidents, the inspection plan
src/sim/      live plant state, the line clock, ripple and money
src/map/      the plant drawing and its four altitudes
src/video/    camera feeds, the other inspection methods, the 3D station model
src/pages/    Ripple, Inspection plan, Customers, Architecture, Report
src/panels/   the rail, the station sheet, the case file, the detective
src/agent/    the detective and the mail reader: Databricks when it is there, saved answers when not
src/report/   the PDF report
src/tour/     the self-running demo
server/       the Databricks App server, its named queries and the AI pipeline
docs/         the full guide, screenshots and a sample report
```

File by file: [where to change things](docs/guide.md#where-to-change-things).

## The hackathon

Inspektor was built by **Team Road2Air** ([contributors](../../graphs/contributors)) for the [Databricks & Diggibyte AI Business Value Hackathon](https://diggibyte.com/ai-business-value-hackathon/) in Stockholm, 1–2 December 2026, and won it.

Our track was *Manufacturing Quality Detective*: link production, machine, quality and customer-support data, find recurring issues and their root causes, and predict quality problems before they escalate. The jury had one question for every team:

> If you were the general manager of this company, would you invest in putting this into production?

Two teams went through to the grand finale at the Data + AI World Tour in Stockholm, where the audience picked the winner.

---

<sub>Camera footage from Pexels and from the ConveyorAD dataset by Alexandre Leclerc (CC BY 4.0). Every clip is credited in <a href="public/feeds/CREDITS.md"><code>public/feeds/CREDITS.md</code></a>.</sub>

[mck-auto]: https://www.mckinsey.com/industries/automotive-and-assembly/our-insights/how-ai-is-transforming-automotive-quality-operations
[mck-warranty]: https://www.mckinsey.com/business-functions/operations/our-insights/transforming-quality-and-warranty-through-advanced-analytics
