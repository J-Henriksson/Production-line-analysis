# Inspektor: the pitch, v2

**Running time 3:00.** This replaces the script in `pitch.md`. It keeps the same story (one seal incident, start to finish) but is built around the challenge as it is written on the slide, and it leads with what the problem costs and what Inspektor saves. Every figure below was read from the app or the workspace on 1 Dec; the column *Where it shows* says where.

## The challenge, and what we answer

The slide says manufacturers have production, machine, quality and customer-support data, that the causes of defects are still found too late, and that this leads to costly rework, customer complaints and production delays. The jury then asks one question: *would you, as general manager, invest in putting this into production?*

So the pitch has three jobs, in this order:

1. **Make the problem cost something.** Late is expensive, and we can say how expensive.
2. **Show each thing the challenge asks for, working, on one incident.**
3. **Say what it saves, in kronor and in time.**

| The challenge asks for | What we show | The figure |
|---|---|---|
| Analyse production data, machine performance, quality records and customer support cases | One case file whose evidence comes from all four: the camera, the leak test, incoming inspection, the support cases. The press's own health reads normal, which rules the machine out. | 4 sources, each named by its table |
| Detect recurring issues | The Customers page: every mail read and tied to a station | 17 of 52 mails point at one station; 15 of those 17 pumps carry a seal from one supplier |
| Identify potential root causes | Suspects ranked against each other, decoys cleared | Lot SL-2291 at 87 %; press calibration 7 %, shift change 4 % |
| Predict quality problems before they escalate | The blue *breach predicted* chip before the limit is crossed, then the route the flaw will take and what it costs at each stop | Caught 9 minutes after the lot is loaded |
| Reduce defects | The incoming limit that would have stopped it | Raise it from 67 to 69 Shore A: 3 of 41 lots rejected, SEK 65 k of seals |
| Resolve customer issues faster | A new mail tied to its station and answered in the customer's language | About 4 seconds, live on Databricks |
| Continuously improve product quality | Per station: what customers say, what watches it today, where to start | 12 stations ranked by customer mail |

## The problem, in thirty seconds

Say it as a cost, not as a data problem.

> Every manufacturer already has the data. It sits in four systems, so the cause of a defect is found late: by an end-of-line tester, or by the customer. And late is what makes it expensive.

Then the one example, with its numbers:

- **17 leakage complaints in three weeks**, in four languages.
- **15 of them** trace to shaft seals from one supplier.
- **1,180 pumps** with those seals are already in the field.
- **Every seal passed incoming inspection.** Nothing was out of spec.

And the reason it matters, which is the strongest slide we have: the same flaw gets more expensive at every stop.

| Where it is caught | What it takes | Per pump | This incident |
|---|---|---|---|
| At the dock | Reject the lot | SEK 9 | SEK 22 k |
| At the seal press | Re-press before the housing is closed | SEK 140 | **SEK 13 k** |
| At the leak test | Strip, re-seal and re-test finished pumps | SEK 620 | SEK 255 k |
| In the field | Service visit and seal kit | SEK 1,800 | SEK 2.12 M |

**200 times more per pump between the dock and the field.** *Where it shows: Ripple page, the price ladder; case file, part 3.*

## What it saves

### Money

| | Figure | How it is worked out | Where it shows |
|---|---|---|---|
| This incident, caught at the press | **SEK 13 k** to contain | 96 pumps re-pressed at SEK 140 | Case file, under *If nothing is done* |
| The same incident without that one camera | SEK 255 k, **19× more** | 412 pumps at SEK 620, found at the leak test | Same line |
| The same incident found by customers | SEK 2.12 M | 1,180 pumps at SEK 1,800 | Ripple price ladder |
| Exposure contained when the actions are approved | **SEK 2.38 M** | 255 k in the plant plus 2.12 M in the field | Case file, *Warranty and scrap exposure* |
| The spec change that prevents the next one | SEK 65 k of seals sent back, against SEK 2.38 M | 3 of 41 lots fall below 69 Shore A | Case file, *Prevent it next time* |
| The whole plant, per year | Inspection costs **SEK 0.90 M**, avoids **SEK 4.84 M**, net **SEK 3.94 M** | Each station inspected by the method that pays best; 4,000 h a year, 0.05 % of parts flawed, SEK 3,720 per bad part that reaches a customer | **Not on screen any more** (see *Traps*). Put it on the last frame. |
| Payback on the inspection spend | About **10 weeks** | 0.90 M against 4.84 M a year | Last frame |

Two things to say honestly if asked. The yearly figures come from the plan's own model, and every assumption in it can be changed on the Inspection plan page. They do not include an Inspektor licence; SEK 3.94 M a year leaves room for one.

One outside figure, if we want it: industrial companies that added AI to their quality tools cut warranty costs by up to 30 % (McKinsey, linked in the README). Do not add others.

### Time and effort

| | Today | With Inspektor | Where it shows |
|---|---|---|---|
| Until someone notices | Three weeks, 17 complaints | **9 minutes** after the lot is loaded | Case file route, *+9 min* |
| Until the cause is known | A cross-functional hunt through MES, ERP, CRM and spreadsheets | On screen when the alert fires; each claim re-runs on the warehouse in seconds | Case file, *Run in Databricks* |
| How far it has spread | Unknown until serial numbers are traced by hand | Counted: **412 pumps** in the plant, 1,180 in the field, 6 customers | Case file, actions |
| What gets re-tested | Everything, to be safe | Those 412 pumps, about 5 hours of test time | Case file, action 2 |
| Reading customer mail | A separate queue, in several languages | 52 mails and cases in six languages, read and tied to a station with nobody triaging | Customers page |
| Answering a customer | Find the right engineer, wait | A reply in the customer's language in **about 4 seconds**, with the known issue attached; a person sends it | Customers page, *New mail* |
| Inspection spend | A camera on every moving process: SEK 1.50 M a year | The right method per station: SEK 0.90 M, **40 % less**, for 95 % of the losses avoided | Plan model; last frame |

## The app can tell it itself

*Scenarios → The demo → Run* (or `?demo` in the address) plays this script in the app, in about two and a half minutes, with the line for each scene under the picture and what Databricks just did beside it. Use it for the live demo and talk over it, or record it and lay the voiceover on top. `Space` holds it, `→` moves on, `Esc` leaves it. It stops at the approval and waits for a person: `→` or the *Approve* button. Run it on the live path (`?agent=genie` from a laptop, or the Databricks App), or the panel will say the results are saved ones.

## Script (3:00)

Spoken pace is about 2.4 words a second. Each voiceover fits its slot.

| Time | On screen | What we say | What the jury takes away |
|---|---|---|---|
| **0:00–0:30** · The problem | Black screen, four lines one by one: *17 leakage complaints · 15 from one supplier · 1,180 pumps in the field · every seal passed inspection*. Then the plant map, calm. | "Every manufacturer already has the data: production, machines, quality records, customer support. It sits in four systems, so the cause of a defect is found late, by a tester or by the customer. At Fjällström Pumps that looked like this: seventeen leakage complaints in three weeks, in four languages, and 1,180 pumps in the field with soft shaft seals from one supplier. Every one of those seals passed inspection." | This is their problem, and it is the one on the slide. |
| **0:30–0:50** · What late costs | Ripple page, the price ladder for the seal incident. Hold on the four prices. | "Late is what makes it expensive. The same flaw costs nine kronor a seal to stop at the dock, a hundred and forty at the press, six hundred at the leak test, and eighteen hundred in the field. Two hundred times more. For this one supplier, that is 2.38 million kronor." | A number for the pain, before any product. |
| **0:50–1:15** · Catch it early | Plant map, zoom into Hall D so every machine shows its live picture. Press `1`: lot SL-2291 is loaded, the blue *breach predicted* chip appears on Seal Press S3, then it turns red. Its camera shows the red window on the seal. | "Inspektor puts every station on one live map, each watched the way its process needs. Today the next lot from that supplier reaches Seal Press S3. Nine minutes later the camera sees seals going in off-axis, while the press itself reads normal. Three weeks of complaints, or nine minutes. Caught here, this lot costs thirteen thousand kronor to contain." | Predicts and detects at the station that causes it. Product and machine are told apart. |
| **1:15–1:50** · Know why | The case file: **1 What happened** (the route), **2 Why we think so** (suspects ranked, evidence with table names). Click **Run in Databricks** on the 4.5× line; the rows appear. | "Finding the cause used to be a cross-functional hunt through four systems. Here it is on screen when the alert fires. The camera drop, leak-test failures at four and a half times baseline, an incoming check that passed this lot at the very edge of tolerance, and fifteen of the seventeen complaints traced by serial number to the same supplier. Every suspect is ranked, the press calibration and the shift change come out clean, and every claim names its table and runs as a query in Databricks." | Root cause with evidence from all four kinds of data, checkable on the spot. |
| **1:50–2:20** · The customer's side | **Customers** page. The table on the right: Seal Press S3 at the top, in red, 17 mails. Click **New mail**, the *Swedish* example, **Read with Databricks**. The mail lands on the seal press, names INC-2291, and a Swedish reply appears. | "The same thread runs from the customer's side. Databricks AI has read every mail and support case, in six languages, and tied each one to the station it points at. Seventeen point at the seal press. A new complaint arrives: in four seconds it is on the line, attached to the open incident, with a reply written in the customer's own language. The plant's data is generated for this demo. This runs live, on their warehouse." | Recurring issues found from support data; customers answered faster. The honest sentence about what is generated. |
| **2:20–2:40** · Fix it | Case file part **3 What to do**: the four actions with owners, then **Approve 4 actions**. The green box shows the rows written to `team_road2air.app.approvals`. S3 recovers. | "The actions are standard containment, filled in from the data: quarantine the lot, re-test four hundred and twelve pumps, not the whole warehouse, notify six customers. Nothing is sent until a person approves, and the approval is written to their workspace with a name on it." | A person stays in control. There is an audit trail. |
| **2:40–3:00** · Why invest | The line under *If nothing is done* in the case file (13 k, 255 k, 19×). Then the last frame: *Inspektor* · inspection SEK 0.90 M a year · avoids SEK 4.84 M · pays back in 10 weeks · the app link · team names. | "One camera, one incident: thirteen thousand instead of two hundred and fifty-five thousand, or 2.1 million in the field. Across the plant, inspecting each station the way it needs costs nine hundred thousand kronor a year and avoids 4.8 million. It runs in their own Databricks workspace. No data leaves." | The answer to the jury's question, in kronor. |

### If we get five minutes

In order of value:

1. **+30 s after "Know why": prevent the next one.** The *Prevent it next time* chart in the case file. "The supplier is not the only problem; the spec is. Raise the incoming limit from 67 to 69 Shore A and it rejects three of forty-one lots: sixty-five thousand kronor of seals, against 2.38 million of exposure."
2. **+30 s after "The customer's side": where else customers point.** Click *Rotor Balancing* in the table: six mails in four languages, what customers say in one sentence, what inspects that station today, where to start. "This is the continuous-improvement list, written by the customers."
3. **+30 s after "Fix it": ask it anything.** The detective drawer with the Genie banner, one question that is not in our test set, then *Show query*. "Nobody wrote this query."
4. **+30 s before "Why invest": what a method is worth.** On a station sheet, switch Seal Press S3 from *Video* to *None*: the view changes to parts passing unchecked and the case file re-prices the incident at SEK 255 k.
5. **+20 s: the other kind of problem.** Compressed air (`4`): one clogged filter, five machines drift together. The machine moves first and the product follows.

## Rules

- **One incident.** The seal story from start to finish. No feature tour.
- **The same figure everywhere.** Say each figure once and make sure it matches the screen:

  | Figure | Where it is on screen |
  |---|---|
  | 17 leakage cases, 15 traced to SUP-114 | Case file evidence; Customers page (Seal Press S3: 17 mails, *15 of 17*); Customers & field panel |
  | 1,180 pumps in the field | Case file, *If nothing is done* |
  | SL-2291, 68 Shore A against 70 ± 3 | Case file route and evidence |
  | 9 minutes, 0.97 → 0.71 | Case file route and evidence |
  | 4.5× leak-test failures | Case file evidence |
  | SEK 9 / 140 / 620 / 1,800 per pump | Ripple price ladder |
  | SEK 13 k at the press, SEK 255 k without that camera (19×) | Case file, the line under *If nothing is done* |
  | SEK 2.38 M exposure | Case file |
  | 412 pumps to re-test, 6 customers to notify, 4 actions | Case file, part 3 |
  | 52 mails and cases, six languages, 12 stations | Customers page header |

- **"Contained", not "saved", for the SEK 2.38 M.** About SEK 2.1 M of it is pumps already in the field. Approving the actions contains that cost; it does not make it disappear.
- **Do not say SL-2291 is in the field.** The complaints trace to the supplier's two earlier soft lots. Today's lot is the one caught at the press.
- **Name the place, show the proof.** When we say "Databricks", a Databricks result is on screen: the rows under *Run in Databricks*, the reply that just arrived, the approval row.
- **One honest sentence about what is generated.** It is in the 1:50 scene. The plant and its data are generated. The app, the warehouse queries, Genie and the AI functions are real. Of the 52 mails, 20 are the workspace's support cases and 32 were written for this demo.
- **Do not explain the interface.** Say what the quality lead learns while the screen shows it.
- **No model names we cannot back up.** "The camera", or "a video model that learns what normal looks like".

## Traps

Things that will go wrong live unless we steer round them. All checked on 1 Dec.

- **Do not click *Load from Databricks* and then *Suggest a plan*.** The measured defect rates in the workspace are zero for 35 of 37 stations, so the suggestion switches 35 stations to *Not inspected*. With the default rates the suggestion is the sensible one behind the yearly figures above.
- **The yearly totals are no longer on the Inspection plan page.** Spend, avoided and net used to sit in its header. They are now only in the plan's model, so they go on the last frame. If we want them on screen in the app, that is a small change; ask.
- **Warm it up.** The SQL warehouse stops after ten idle minutes, and the first AI call after a quiet spell takes about 15 seconds instead of 4. Open the app a minute before, and open the Customers page once.
- **Use the live path for the Customers scene.** On the Databricks App it is live by itself. From a laptop it needs `npm run server` running and `?agent=genie` in the address; without that the page shows a saved copy and a new mail is read by keyword rules, which the page says.
- **Start from the default inspection plan** (`?policy=default`). The plan is kept in the browser.
- **The app server's sign-in can go stale after an hour on a laptop.** Fixed in `server/index.js` on 1 Dec, but a server started before that needs a restart.

## If they ask

- **"Is this real?"** The plant and its data are generated, and we say so. What runs is real: a Databricks App, SQL on their warehouse, Genie over Unity Catalog, AI functions reading the mail.
- **"What does it take to start?"** One camera on the worst process and the tables they already have. The plant is a config file; a station is one entry.
- **"How do you know which station a complaint points at?"** A language model picks from the plant's own list of process steps. It is a pointer for the line owner, not a verdict; the serial-number trace to the lot and supplier is an ordinary join.
- **"Why Databricks?"** The data is already there, under their own governance. Nothing is copied out, and every figure on screen is a query they can read.
- **"What about the things a camera cannot see?"** That is the Inspection plan: each station is watched by the method that pays, a sensor where it is a measurement, a camera where it only shows in motion.

## Before 15:45

- [ ] Decide where the demo runs. If it is the Databricks App, run `npm run deploy` and open the Customers page once to check it reads live.
- [ ] Record the Customers scene on the live path. Check the Swedish example lands on Seal Press S3 with INC-2291 and a Swedish reply.
- [ ] Make the last frame: SEK 0.90 M a year, avoids SEK 4.84 M, pays back in 10 weeks, the app link, team names.
- [ ] Every figure in the voiceover matches the screen (the table under *Rules*).
- [ ] Pick the unscripted Genie question for the five-minute version and test it on the app.
- [ ] Export a backup recording of the offline app with the same voiceover.

Recording advice (scene by scene, voiceover first, 1920×1080 at 125–150 % zoom, captions on) is unchanged from `pitch.md`.
