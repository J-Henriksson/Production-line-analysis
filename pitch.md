# Inspektor: pitch and demo video

**Running time: 3:00.** The brief suggests a demo of about 3 minutes. What exactly is due at 15:45 is still an open question (brief §5): a video, a link or slides, and for how long. If we're given 5 minutes, use the extensions marked **[+5 min]** and leave everything else as it is.

## The one directive

The jury scores one question: *"If you were the general manager of this company, would you invest in putting this into production?"*

Every second of the video answers that question for **Fjällström Pumps AB**. Three things have to land:

1. **The problem costs them money they can name.** 17 leakage tickets and 1,180 pumps in the field, all traced back to a seal lot that passed inspection.
2. **Inspektor found it at the station, weeks earlier, and showed why.** It follows the evidence from the customer back to the supplier lot, and every claim names its source table.
3. **It runs in their own Databricks workspace today.** Real tables, real Genie, a person approves the fix. They're not buying a slide.

The video tells **one story, the seal incident, from start to finish.** No feature tour.

## Rules

- **One incident.** Leave out the spindle, oven and compressed-air scenarios, except for one possible sentence at the end.
- **The same figure everywhere.** SEK 2.38M avoided, 17 tickets, 1,180 units, lot SL-2291, 4.5× baseline. Say each figure once, and make sure it matches the screen.
- **Name the place, show the proof.** When we say "Databricks", show a Databricks screen: the table, the Genie SQL, the app URL. A logo or the word alone isn't proof.
- **Don't explain the UI.** Never say "here you can see the rail" or "this button opens". Say what the quality lead learns, while the screen shows it.
- **Be honest about what's synthetic.** The plant and its data are generated, and we say so in one sentence. The pipeline, the queries and the agent are real. Never claim the video model ran on real footage unless plan §5.5 was actually done.
- **No intro about us, no agenda, no "thank you for watching".** The team names go on the last frame.

## Script (3:00)

| Time | On screen | What we say (about) | The point it makes |
|---|---|---|---|
| **0:00–0:20** · Hook | A black screen with three numbers appearing one by one: *17 leakage tickets · 4 languages · 1,180 pumps in the field*. Then the plant map, calm. | "Fjällström Pumps makes 1,900 pumps a day. Three weeks ago a lot of shaft seals arrived slightly soft, still inside tolerance. It passed inspection. Today they have 17 leakage complaints in four languages and 1,180 pumps in the field carrying those seals. Every signal needed to stop it existed on day one, spread across four systems that never talk to each other." | The cost exists, and it's familiar to anyone who runs a plant. |
| **0:20–0:40** · See it | The plant at supply-chain altitude, then zooming in to the plant. No colour. Then lot SL-2291 is loaded and D2 turns red. | "Inspektor puts every machine on one map, and each one carries a camera with a video model. A healthy plant has no colour. Nine minutes after this lot is loaded, the camera on Seal Press S3 sees seals going in off-axis. The machine's own sensors still read normal." | It caught the problem at the station, not at the customer. Product and machine are tracked separately. |
| **0:40–1:00** · See it coming | The flaw spreading downstream, amber stops, money at risk climbing. A brief cut to the Ripple page. | "A flaw never stays at one station. Inspektor shows where this one goes next, how many units are already downstream, and what that's worth in SEK, climbing as it spreads." | Spread is counted, not guessed. Money is on the screen from the start. |
| **1:00–1:40** · Know why | Open the case file. The route numbered from customer back to supplier. The suspects ranked: SL-2291 first, the shift change and press calibration ruled out. Customer signals: tickets translated and linked to the lot. | "The detective works backwards: 17 tickets, to serial numbers, to batches, to leak-test failures at 4.5 times baseline, to the seal press, to an inspection that passed at the edge of tolerance, to supplier lot SL-2291. It ranks every suspect, and the shift change and recent calibration come out clean. Every claim names the table it came from." | The core of the product: a root cause with evidence. The decoys show it's analysis, not a lookup. |
| **1:40–2:10** · Ask it anything | **Databricks proof.** In the app on its Databricks URL, ask the detective a question nobody scripted: *"Which supplier has the most leakage tickets per thousand units shipped?"* Show the answer, then *Show query*: the SQL Genie wrote. Cut for 3 seconds to the `gold` tables in Unity Catalog. | "This is running in Databricks now. The answers come from Genie writing SQL over governed tables in Unity Catalog. We didn't script this question." | It's real and it runs where their data already lives. This answers "would I put this into production". |
| **2:10–2:35** · Fix it, count it | The actions with owners, then **Approve**. The audit entry. S3 recovers, the plant goes calm, and *saved through quality control* jumps by SEK 2.38M. | "Nothing is dispatched until a person approves it. One click sends the actions to their owners and logs who approved them. For this incident alone that's SEK 2.38 million in warranty and scrap avoided." | A person stays in control. The value is in SEK, per incident. |
| **2:35–3:00** · Why invest | One slide: the business case per year, with its assumptions visible (see below). Then the last frame: *Inspektor*, the app link, team names. | "One camera on their worst process is already a product, and the map grows one station at a time. It runs in their own workspace, so no data leaves. On our assumptions that's SEK X a year for Fjällström, and every manufacturer on the challenge slide has the same problem." | The answer to the jury's question, in their terms. |

### [+5 min] extensions, in order of value

1. **+40 s, after "Know why":** the machine altitude. The live camera playing on the map, the model view, and confidence crossing the threshold with its forecast. This shows the video model is behind the alert.
2. **+30 s, after "Ask it anything":** the Databricks pipeline. Lineage in Unity Catalog from bronze to silver to gold, and the ticket-translation step (`ai_query`) turning a Swedish ticket into a tagged row.
3. **+30 s, before "Why invest":** compressed air, in two sentences. "The other kind of problem: here the machine moves first and the product follows, and one clogged compressor filter shows up at five machines." This proves the same map handles machine-side faults.
4. **+20 s:** the PDF report the quality lead sends on.

## The business-case slide

One slide, four lines, every assumption written on it. The brief (§8.1) says to state every assumption, and the jury will check.

```
Fjällström Pumps AB · Västerås Plant 2 · ~1,900 pumps/day
Incidents like this per year:            N      (assumption)
Exposure avoided per incident:           SEK 2.38M  (seal incident, as computed in the app)
Cost of Inspektor per year:              SEK Y  (cameras, Databricks compute, licence)
Net value per year:                      SEK X
```

**N and Y aren't decided yet.** The team has to agree on them and fill them in before recording, then use the same X in the voiceover. Don't add other statistics. If we want one outside figure, use the McKinsey one in the README (warranty cost cut by up to 30%) and say where it's from.

## What we leave out

| Leave out | Why |
|---|---|
| The four altitudes as a feature, light mode, the phone layout, keyboard shortcuts | They're nice, but they don't answer the jury's question. They can appear in passing, never as a topic. |
| The Architecture page in full | A single box diagram tells a GM nothing. The Databricks screens prove the same point better. If it's shown, show it for 3 seconds, with the incident path lit. |
| "We used React, TypeScript, Vite" | Nobody is investing in the stack. |
| How V-JEPA works | One phrase is enough: "a video model that learns what normal looks like". Only go further if plan §5.5 ran for real. |
| A slide about competitors or the market | One sentence at the end covers it. Axion only comes up if someone asks. |
| Our hackathon process, what was hard, what's next | Not in the video. Keep it for Q&A at the finale. |

## Recording

- **Record each scene separately**, then cut them together. One long take means one slip ruins it.
- **The voiceover goes on afterwards**, read from this script by one voice. Record it first and cut the screen to it, not the other way round.
- **Use 1920×1080 at 125–150% browser zoom**, so the figures can be read on a projector. Dark mode. Hide the cursor except when clicking.
- **Run scenes 0:20–1:40 and 2:10–2:35 from the offline app** (`?auto=0`, press `1` for the seal scenario) if the Databricks data isn't ready. It tells the same story. **Scene 1:40–2:10 must be the Databricks version.** If Genie isn't working by recording time, show the gold table and the SQL in the Databricks SQL editor instead, and say "queried in Databricks", not "the agent answered".
- **Captions on.** Jurors may watch without sound.
- **Make a backup:** a 3:00 screen recording of the offline app with the same voiceover, in case the Databricks App is down at the finale.

## Checklist before 15:45

- [ ] Find out what's due and how long it can be. Choose 3:00 or the +5 min version.
- [ ] Fill in N, Y and X on the business-case slide, and get the team to agree on them.
- [ ] The acceptance test passes in Databricks (SL-2291 and SUP-114 come out first without being named in the query).
- [ ] The unscripted Genie question works on the Databricks App URL, and the SQL can be shown.
- [ ] Every figure in the voiceover matches the screen: 17, 1,180, 4.5×, SL-2291, SEK 2.38M.
- [ ] Voiceover recorded, scenes cut to it, captions added.
- [ ] The final frame has the app link and team names.
- [ ] The backup offline video is exported.
