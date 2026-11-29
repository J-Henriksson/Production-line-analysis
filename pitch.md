# Inspektor: pitch and demo video

**Running time: 3:00.** The brief suggests a demo of about 3 minutes. What exactly is due at 15:45 is still an open question (brief §5): a video, a link or slides, and for how long. If we're given 5 minutes, use the extensions marked **[+5 min]** and leave everything else as it is.

## The one directive

The jury scores one question: *"If you were the general manager of this company, would you invest in putting this into production?"*

Every second of the video answers that question for **Fjällström Pumps AB**. Three things have to land:

1. **The problem costs them money they can name.** 17 leakage complaints in three weeks. 15 of them trace to soft shaft seals from one supplier, SUP-114, and 1,180 pumps with those seals are already in the field. Every lot passed incoming inspection.
2. **Inspektor catches today's lot at the press, and shows why.** The next lot from the same supplier, SL-2291, is caught at Seal Press S3 nine minutes after it's loaded. The detective then joins that to three weeks of complaints, and every claim names its source table.
3. **It runs in their own Databricks workspace, and it pays for itself.** Genie answers an unscripted question with SQL over Unity Catalog. A person approves the fix. The inspection plan shows what it costs and what it saves per year.

The video tells **one story, the seal incident, from start to finish.** No feature tour.

## The story, in one paragraph

SUP-114 is a second source for shaft seals. Over the last weeks it delivered lots at the soft edge of tolerance (SL-2265, SL-2278). They passed incoming inspection, mostly passed the leak test, shipped, and started leaking weeks later. That's the 17 complaints and the 1,180 pumps. **Today** lot SL-2291 arrives: the softest yet, 68 Shore A against 70 ± 3, so it passes as well. This time the camera on Seal Press S3 sees the seals going in off-axis. The detective's job is to show that this morning's alert and three weeks of complaints have the same cause.

**Don't say that SL-2291 is in the field, or that the complaints trace to SL-2291.** They trace to the supplier's earlier lots. The case file and the support panel say so on screen.

## Rules

- **One incident.** Leave out the spindle, oven and compressed-air scenarios, except for one possible sentence at the end.
- **The same figure everywhere.** Say each figure once, and make sure it matches the screen:

  | Figure | Where it is on screen |
  |---|---|
  | 17 leakage cases, 15 of them traced to SUP-114 | Customers & field panel, case file evidence |
  | 1,180 pumps in the field | Case file, "If nothing is done" |
  | SL-2291, 68 Shore A | Case file route and evidence |
  | 9 minutes, 0.97 → 0.71 | Case file route (+9 min) and evidence |
  | 4.5× baseline leak-test failures | Case file evidence |
  | SEK 13 k at the press, SEK 255 k without that camera (19×) | Case file, the line under "If nothing is done" (default plan) |
  | SEK 2.38 M exposure | Case file, "Warranty and scrap exposure" |
  | 4 actions approved | Case file, part 3 |
| SEK 898 k spend, 4.84 M avoided, 3.94 M net per year | Inspection plan page after *Suggest a plan*, default rates. With Databricks rates, read them off the screen |

- **Name the place, show the proof.** When we say "Databricks", show a Databricks screen: the app URL, the Genie banner, the SQL, the catalog. A logo or the word alone isn't proof.
- **Don't explain the UI.** Never say "here you can see the rail" or "this button opens". Say what the quality lead learns, while the screen shows it.
- **Be honest about what's synthetic, in one sentence** (it's in the 1:40 scene). The plant and its data are generated. The Databricks App and Genie are real.
- **No model names we can't back up.** Say "the camera" or "a video model that learns what normal looks like". Don't say V-JEPA, and don't say a model ran on the footage, unless plan §5.5 was actually done.
- **"Contained", not "saved" or "avoided", for the SEK 2.38 M.** About SEK 2.1 M of it is pumps already in the field. Approving the actions contains that cost (service notice and seal kits). It doesn't make it disappear.
- **No intro about us, no agenda, no "thank you for watching".** The team names go on the last frame.

## Script (3:00)

Spoken pace is about 2.4 words a second. Each voiceover below fits its slot at that pace.

| Time | On screen | What we say | The point it makes |
|---|---|---|---|
| **0:00–0:20** · Hook | Black screen, three lines appearing one by one: *17 leakage complaints · 15 traced to one supplier · 1,180 pumps in the field*. Then the plant map, calm. | "For three weeks, Fjällström Pumps has been getting leakage complaints. Seventeen of them, in four languages. Behind them are 1,180 pumps in the field with soft shaft seals from one supplier, and every seal passed inspection. The signals were there, spread across four systems that never talk to each other." | The cost exists, and it's familiar to anyone who runs a plant. |
| **0:20–0:40** · See it | The plant at supply-chain altitude, zooming in to the plant. Stations show their inspection method; no colour. Press `1`: lot SL-2291 is loaded and D2 turns red. | "Inspektor puts every station on one map, each watched the way its process needs: a camera where a flaw only shows in motion, a sensor where it's a measurement. Today the next lot from that supplier reaches Seal Press S3. Nine minutes later its camera sees seals going in off-axis. The press itself reads normal." | It's caught at the station, not at the customer. Product and machine are tracked separately. |
| **0:40–1:00** · How far it got | The leak test turning red, *At risk right now* in the rail. A 4-second cut to the Ripple page: the route under *How far it got* and the price ladder. | "Nothing stopped the line, because nothing looked wrong: the lot passed incoming inspection and the press reads normal. Until someone sees it, a flaw travels inside the pumps. Inspektor shows how far this one got, and what it costs to contain at each stop." | Realistic: plants contain a flaw once it's seen; the problem is seeing it. Containment scope is counted, not guessed. |
| **1:00–1:40** · Know why | The case file, part by part: **1 What happened** (the route; stop 6 is the supplier's *earlier* lots in the field), **2 Why we think so** (suspects ranked, SL-2291 at 87%; evidence with table names). Click *Show query* on the 4.5× line. Then the Customers & field panel: tickets in four languages with English translations, *15/17 tied to a lot*. | "The detective joins the two halves of the story. This morning: the camera, leak-test failures at four and a half times baseline, and an incoming check that passed this lot at the very edge of tolerance. The last three weeks: fifteen of the seventeen complaints, traced by serial number to earlier lots from the same supplier. It ranks every suspect, and the shift change and last week's press calibration come out clean. Every claim names the table it came from." | The core of the product: a root cause with evidence. The decoys show it's analysis, not a lookup. |
| **1:40–2:10** · Check it, ask it | **Databricks proof.** The app on its `databricksapps.com` URL. In the case file, click **Run in Databricks** on the 4.5× evidence line: the query runs on the warehouse and the rows appear under it. Then open the detective drawer (*Genie* banner) and ask a question that isn't in our acceptance test. Show the answer, then *Show query*. | "The plant's data is generated for this demo, but this part is live in Databricks. Every claim in the case runs as a query on their warehouse, right here. And for anything we didn't think of, Genie turns a plain question into SQL over governed tables in Unity Catalog. Nobody wrote this query." | It's real, the evidence can be checked on the spot, and it runs where their data already lives. |
| **2:10–2:35** · Fix it, count it | Case file part **3 What to do**: the line under *If nothing is done* ("caught at Seal Press S3 by video model: SEK 13 k … Without that check … SEK 255 k, 19× more"). The four actions, each with its owner and *Because: …*, then **Approve 4 actions**. The green box shows the rows written to `team_road2air.app.approvals` with your name. S3 recovers. | "Caught at the press, this lot costs about thirteen thousand kronor to contain. Without that one camera, it's two hundred and fifty thousand at the leak test. The actions are the standard containment for a bad supplier lot, filled in from the data, and nothing is sent until a person approves. The approval is written to their Databricks workspace, with the approver's name." | A person stays in control, and there's an audit trail. One camera, priced against one incident. |
| **2:35–3:00** · Why invest | The Inspection plan page. Click **Load from Databricks** (each station's measured defect rate), then **Suggest a plan**. Hold on the four totals, then click one station's *Avoids /yr* figure to show the sum behind it. Then the last frame: *Inspektor*, the app link, team names. | "Across the whole plant, with defect rates measured in their own data, the suggested plan costs about X a year and avoids Y in expected losses. Every figure opens into its sum, parts times defect rate times what's caught times what each catch saves, and they can change any input. It runs in their own Databricks workspace, so no data leaves." | The answer to the jury's question, in their terms, and checkable. |

### [+5 min] extensions, in order of value

1. **+30 s, after "Know why": prevent it next time.** The *Prevent it next time* chart in the case file: leak-test failure by incoming seal hardness. "The supplier isn't the only problem: the spec is. Raise the incoming limit from 67 to 69 Shore A and it would have rejected 3 of 41 lots: SEK 65 thousand of seals sent back, against 2.38 million of exposure." It's the most surprising finding in the product.
2. **+30 s, after "Fix it": the counterfactual, live.** On the Inspection plan page, set S3 to *None*: the seal incident moves to the leak test (SEK 255 k). Set the leak test to *None* as well: it reaches the field (SEK 2.12 M). "This is the question a GM actually asks: where is a camera worth it?"
3. **+30 s, after "Ask it anything":** the Databricks side: the tables in Unity Catalog, and lineage if the pipeline exists. Only show what's really there.
4. **+30 s, before "Why invest":** compressed air, in two sentences. "The other kind of problem: here the machine moves first and the product follows, and one clogged compressor filter shows up at five machines." This proves the same map handles machine-side faults.
5. **+20 s:** the PDF report the quality lead sends on.

## The business case

The Inspection plan page **is** the business-case slide. It shows the figures, and every assumption beside them is editable, which is what brief §8.1 asks for. After *Suggest a plan*, with the default assumptions (no Databricks rates loaded). **If the rates load from Databricks, the totals change: read them off the screen and put them in the 2:35 voiceover as X and Y.**

```
Fjällström Pumps AB · Västerås Plant 2 · 37 inspected stations
Inspection spend (cameras, sensors, compute):   SEK 898 k / yr
Expected losses avoided:                        SEK 4.84 M / yr
Net:                                            SEK 3.94 M / yr
Assumptions: 4,000 h/yr · 500 flaws per million units · SEK 3,720 per unit that reaches a customer
```

These figures don't include an Inspektor licence. If anyone asks, say so, and say that SEK 3.94 M a year leaves room for one. Don't add other statistics. If we want one outside figure, use the McKinsey one in the README (warranty cost cut by up to 30%) and say where it's from.

## What we leave out

| Leave out | Why |
|---|---|
| The four altitudes as a feature, light mode, the phone layout, keyboard shortcuts, the 3D twin | They're nice, but they don't answer the jury's question. They can appear in passing, never as a topic. |
| The Architecture page in full | A single box diagram tells a GM nothing. The Databricks screens prove the same point better. If it's shown, show it for 3 seconds, with the incident path lit. |
| "We used React, TypeScript, Vite" | Nobody is investing in the stack. |
| How the video model works | One phrase is enough: "a video model that learns what normal looks like". Only go further if plan §5.5 ran for real. |
| A slide about competitors or the market | One sentence at the end covers it. Axion only comes up if someone asks. |
| Our hackathon process, what was hard, what's next | Not in the video. Keep it for Q&A at the finale. |

## Recording

- **Record each scene separately**, then cut them together. One long take means one slip ruins it.
- **The voiceover goes on afterwards**, read from this script by one voice. Record it first and cut the screen to it, not the other way round.
- **Use 1920×1080 at 125–150% browser zoom**, so the figures can be read on a projector. Dark mode. Hide the cursor except when clicking.
- **Start every scene from the default inspection plan** (`?policy=default`). The plan is saved in the browser, and *Suggest a plan* changes the seal story: it makes Seal & O-ring QC critical, so the incident is caught at incoming QC (SEK 21.6 k) instead of at S3, and D2 no longer turns red first. **Record the 2:35 scene last**, and reset with `?policy=default` before re-recording anything else.
- **Run scenes 0:20–1:40 and 2:10–2:35 from the offline app** (`?auto=0`, press `1` for the seal scenario) if that's steadier. It tells the same story. **Scene 1:40–2:10 must be the Databricks App with Genie connected.** If Genie isn't working by recording time, show the tables and the SQL in the Databricks SQL editor instead, and say "queried in Databricks", not "Genie answered".
- **Ask Genie from the detective drawer, not from the box in the case file.** Only the drawer shows *Show query*.
- **`?case=seal` in the address** starts the seal incident and opens its case file about 25 seconds later. Use it to record the case-file scenes without clicking through the map.
- **Run in Databricks** in the case file tries the named query on the warehouse first. If that can't run, it asks Genie the same question and says so under the rows. Try every evidence line before recording, and only film the ones that work.
- **Captions on.** Jurors may watch without sound.
- **Make a backup:** a 3:00 screen recording of the offline app with the same voiceover, in case the Databricks App is down at the finale.

## Checklist before 15:45

**Fix in the app before recording**

- [x] A Danish support case is in the list, so "4 languages" is true.
- [x] No "V-JEPA" in the evidence. The station sheet labels the model section as the production design.
- [x] The catalog on screen is `team_road2air`, and the evidence cites `vision.…`, `mes.…`, `erp.…`, `crm.…` tables.
- [x] Approve writes to `app.approvals` on the Databricks App, signed with the signed-in user.
- [x] The two field costs are labelled: SEK 1,800 is a seal-kit swap (the ladder); SEK 3,720 is the long-run average for any bad part (the plan).
- [ ] **The table names in `server/queries/*.sql` must match the workspace.** They're written against the MVP plan's names (`mes.test_results`, `mes.unit_components`, `erp.supplier_lots`, `silver.support_cases_en`, `silver.station_quality_1m`, `vision.inference_events`). Fix any that differ; the column names too.

**Databricks**

- [ ] The Genie space is set (`GENIE_SPACE_ID`), the app is deployed (`npm run deploy`), and the drawer shows the Genie banner on the app URL.
- [ ] User authorization is on for the app with the scopes `dashboards.genie` **and `sql`**. The `sql` scope lets *Run in Databricks*, *Load from Databricks* and *Approve* run as the signed-in user on the team warehouse.
- [ ] The signed-in user can create `app.approvals` in `team_road2air`, or someone creates it once (`server/queries/approvals_create.sql`).
- [ ] The acceptance test passes in Databricks: SL-2291 and SUP-114 come out first without being named in the query.
- [ ] **Pick the unscripted question, and test it on the app URL.** It must not be one of our acceptance-test queries. Candidates: *"How many shaft-seal leakage cases did we get per week over the last 12 weeks?"* · *"Which customers received pumps with SUP-114 seals, and how many each?"* · *"Which seal lots had the highest leak-test failure rate this month?"* Check the answer and the SQL beforehand. Ask it live on camera.

**The video**

- [ ] Find out what's due and how long it can be. Choose 3:00 or the +5 min version.
- [ ] Every figure in the voiceover matches the screen (the table under *Rules*).
- [ ] Voiceover recorded, scenes cut to it, captions added.
- [ ] The final frame has the app link and team names.
- [ ] The backup offline video is exported.
