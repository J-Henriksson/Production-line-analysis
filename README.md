<div align="center">

<img src="docs/mark.svg" width="72" alt="Inspektor mark: a ring with one small flaw on it" />

<h1>Inspektor</h1>

<h3>Video-native quality intelligence for the factory floor</h3>

<p>
Every machine gets a camera and a video model, and reports its own health.<br/>
All of it sits on one map you can zoom, from the supply chain down to a single spindle.<br/>
When quality starts to slip, the map shows where, what it will hit next, why, and what it is costing.<br/>
Because a small flaw at one station never stays at that station.
</p>

<p><b><a href="https://j-henriksson.github.io/Production-line-analysis-/">Open the live app</a></b> · works on desktop and phone</p>

<p>
<img alt="Built for Databricks" src="https://img.shields.io/badge/built%20for-Databricks-ff3621?logo=databricks&logoColor=white&labelColor=15191c" />
<img alt="React 19" src="https://img.shields.io/badge/React-19-61dafb?logo=react&logoColor=white&labelColor=15191c" />
<img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white&labelColor=15191c" />
<img alt="Vite" src="https://img.shields.io/badge/Vite-8-0b7a4f?logo=vite&logoColor=white&labelColor=15191c" />
</p>

<img src="docs/shots/demo.gif" width="100%" alt="Animated walkthrough: supply chain, plant, a flaw spreading downstream, zooming into one machine, the ripple view, the case file" />

<sub>One continuous take: supply chain → plant → a flaw spreading hall to hall → zooming into the machine that shows it → ripple view → case file.</sub>

</div>

<br/>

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
- [Customers: every mail tied to the line](#customers-every-mail-tied-to-the-line)
- [Intended effect](#intended-effect)
- [How easily it applies to your plant](#how-easily-it-applies-to-your-plant)
- [Try it](#try-it)

## Why this exists

Manufacturers already collect production, machine, quality and customer-support data. Defects are still found late, and usually by the wrong person: an end-of-line tester, a service technician, or the customer.

- Manufacturers often spot a quality issue only once similar warranty claims have piled up, when containing it is already expensive ([McKinsey][mck-auto]).
- 85% of automotive manufacturers are still early or midway in pulling their quality data together, and only 18% use AI in production to predict issues ([McKinsey][mck-auto]).
- Industrial companies that added AI to their usual quality tools have cut warranty costs by up to 30% ([McKinsey][mck-warranty]).
- One vendor in this space puts the cost of poor quality at up to 10% of annual revenue ([Axion][axion]). Treat that as an upper bound.

Here is what "found late" looks like at a pump maker. A lot of shaft seals arrives slightly softer than usual. It is still inside tolerance, so it passes incoming inspection. On the seal press, those seals seat a fraction of a millimetre off-axis. Nobody sees it. Three weeks later, support has 17 leakage tickets in several languages, and 1,180 pumps carrying those seals are already in the field.

Every signal needed to stop that existed on day one. It sat in four systems that never talk to each other, and the earliest one, what a camera over the seal press could have seen, wasn't being watched at all.

## Mission

> **Make the quality of every process in a plant visible on one live map, show how a problem at one point reaches the rest, and connect what the cameras see to what the customers report.**

A quality lead should be able to do four things from one screen:

1. **See it.** One look at the plant says which hall is healthy and which isn't, for the product and for the machines.
2. **See it coming.** Get warned before a threshold is crossed, and see what sits downstream of the problem.
3. **Know why.** Follow the evidence from a customer complaint back to its root cause, then approve the fix.
4. **Know what it is worth.** See what is at risk right now, what has been lost today, and what quality control has saved.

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
<td align="center"><b>Line</b><br/><sub>one hall, every machine with its picture</sub></td>
<td align="center"><b>Machine</b><br/><sub>camera, product, components</sub></td>
</tr>
</table>

- **Supply chain.** Five suppliers on the way in, four customer groups on the way out, the plant as eight blocks. A flaw that started at a supplier is marked all the way back to that supplier; one that reached the field is marked out to the customers who have it.
- **Plant.** Eight halls, 40 machines, every conveyor between them. Each hall carries what it has lost today and its quality index. Line weight is what one part is worth at that point. Dotted lines are utilities: compressed air, coolant, cooling water. Hover a machine and everything it feeds stays inked while the rest steps back.
- **Line.** Scroll in or click a hall. Every machine in it carries a card, so one hall reads as an overview. Above the conveyor: what watches the product (the camera playing live, or the instrument of the station's method) and its quality figure. Below it: the machine's health, OEE and the component furthest from normal. Squares are process steps; diamonds are inspection gates. Click a card to open the machine.
- **Machine.** Keep scrolling. The card opens into the full sheet: the picture, what the model says about the product, the defect rate and the money lost here, and all the machine's component readings.

**A camera plays at the speed it was filmed at.** Every clip runs at its own speed, start to end and round again, and is never sped up, slowed or moved to keep time with the belts: a steady clip is a smooth one. The parts are counted as they pass in the picture. The window on a part fades in as the part comes into view and out as it leaves, and where a part's place is empty only for a moment (a nest between two parts on an indexing table) the window stays. One clip keeps footage with a marked defect for the parts the station flags: going to it is a short dissolve onto a second player that already stands on the frame, so the picture never waits. Every clip stops when the line stops. Sensor readings, sound recordings and manual samples step on the line's own clock, with the parts on the belts.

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

### How the plant is laid out

The pump plant follows the pattern Nordic manufacturers build to: goods in and incoming inspection; **parallel machining lines per component** (housings on one, shafts on another, the way an engine plant runs separate block and crankshaft lines); heat and surface treatment; a **sub-assembly shop** (motors) feeding a takt-driven main line at a marriage point; **end-of-line test cells with a rework loop**; dispatch. Utilities sit in the middle and serve all of it, which is why one clogged compressor filter can show up in five machines at once.

## Two signals per machine

Every station mark on the map is a square with a dot in it. The **square is the machine**; the **dot is the product it makes**. They are tracked separately because they fail separately, and which one moves first says what kind of problem it is.

<table>
<tr>
<td width="50%"><img src="docs/shots/machine.jpg" alt="Seal press: product reading in red, machine health normal" /></td>
<td width="50%"><img src="docs/shots/air-machine.jpg" alt="Torque station: machine health in red, air supply low, product reading following" /></td>
</tr>
<tr>
<td align="center"><b>Product bad, machine fine</b><br/><sub>Seal press: confidence below threshold, machine health normal. Look upstream, at the material.</sub></td>
<td align="center"><b>Machine first, product follows</b><br/><sub>Torque station: air supply low, machine health falling, product following. Look at what the machine depends on.</sub></td>
</tr>
</table>

- **Product quality** comes from the camera: a confidence score per clip against an alert threshold, with a forecast.
- **Machine health** comes from the machine: a condition index, OEE (availability × performance × quality) and four component readings per machine type, such as spindle vibration, press force, air supply or zone temperature.
- **Utilities** are machines with no product of their own. They have no dot, only a frame, and a fault in one reaches every machine that draws on it.

<p align="center">
<img src="docs/shots/air.jpg" width="100%" alt="Plant view: a compressor fault in Utilities reaching five machines in Assembly along the air line" />
<br/><sub>A clogging intake filter on the compressor. No machine in Assembly is faulty; they share a supply.</sub>
</p>

## What quality costs, at every level

Quality control is not one station; it is a chain of chances to catch something, and each chance is more expensive than the last. The map shows that in money at every altitude.

<p align="center">
<img src="docs/shots/plant-propagated.jpg" width="100%" alt="Plant view during the seal incident: quality index and money saved in the rail, money at risk climbing, thick lines downstream, losses per hall" />
</p>

- **Two headline figures lead the rail:** the **plant quality index**, and **SEK saved through quality control**. Saved is a running total: every flaw a station catches is credited with the work that would otherwise have been built on top of it, and an incident stopped by an approved fix adds its full exposure. Under them: SEK **at risk right now** (climbing as a flaw reaches each stop) and **lost today** (scrap, rework and machines running below par, counted where each defect is found).
- **Line weight is value.** A housing casting arrives worth SEK 310; machined and coated it is worth SEK 1,000; a finished, tested, packed pump is worth SEK 3,840. Conveyors are drawn thicker as the part on them gains value, so you can see why the same flaw costs more the further it rides.
- **Gates are diamonds.** Incoming QC, the CMM, coating inspection, motor test and the end-of-line tests exist to stop flaws rather than add value. In the seal incident the first gate passes the lot because nothing is out of spec. That one miss is what the rest of the map then shows.
- **Each altitude has its own money reading.** Supply chain: what an open flaw has put at risk, on the supplier it came from. Plant: SEK lost per hall today. Line: what a part is worth at each station. Machine: what catching a flaw there costs against what it becomes.

Defects are priced at half the value of the part where they are found (the rest is recovered by rework). A catch is credited with half the value the part would still have gained by the end of the line. At-risk money is each stop's suspect units at their value there, scaled to the incident's full exposure.

## Every node is a camera with a model behind it

<p align="center">
<img src="docs/shots/camera-wall.jpg" width="100%" alt="Six line cameras with the model view drawn on top" />
<br/><sub>Six of the 37 line cameras. Top row: three stations below threshold. Bottom row: three running normally.</sub>
</p>

The [inspection plan](#inspection-plan-how-each-station-is-watched) starts with the flaw a station needs to catch. For a camera check, the choice depends on what makes the flaw visible and what examples are available.

**Defect photos are hard to collect.** On a healthy line, failures are rare. A team setting up a detector for a new part can spend time waiting for those failures, then marking each defect by hand. The work instruction and approved parts are available much earlier. [Research on data scarcity in industrial inspection](https://www.mdpi.com/1999-4893/19/4/259)

```mermaid
---
config:
  flowchart:
    wrappingWidth: 204
    nodeSpacing: 14
    rankSpacing: 32
---
flowchart LR
  accTitle: Choosing a camera check and where a vision-language model helps
  accDescr: OpenCV measures a visible feature, YOLOv8 locates known defects, and V-JEPA 2 supports checks where motion matters. A vision-language model can explain a frame flagged by YOLOv8. A new part with few labelled defects can use the same model with approved photos and work instructions to screen early units.
  check(["What does the station need to check?"])
  check --> measure["`**Measure a known feature**
  OpenCV tracks the press tool`"]
  check --> still["`**Find a known visible defect**
  YOLOv8 locates a missing screw`"]
  check --> motion["`**Judge how a cycle unfolds**
  V-JEPA 2 + classifier checks seal motion`"]
  newPart["`**New part with few defect photos**
  Work instruction + approved photos`"]
  still -->|Explain a flagged result| vlm["`**Vision-language model**
  Compares the part with the approved reference`"]
  newPart -->|Screen the first units| vlm
```

- **After a YOLOv8 flag.** The VLM compares the close-up with the reference and describes the visible difference for the quality lead.
- **When defect examples are scarce.** The VLM uses approved parts and the work instruction to flag possible issues on the first units. The quality engineer can start testing the inspection before a labelled defect set exists and validate it before using it on the line. [Research on inspection from good examples](https://arxiv.org/abs/2303.14814)

**Build training data as the line runs.** The VLM would compare a flagged image with the approved reference and work instruction, then suggest a label for the operator to review. If it suggests a missing screw and the operator finds the screw on the part, the operator marks it as a false alarm. Inspektor would save the image with the reviewed label, building a dataset to train the next version of the detector.

**VLM suggests a label → Operator confirms or corrects → Image and reviewed label feed detector training**

**Learn from ordinary production footage.** We could use unlabelled footage from the line to adapt a vision model to its parts, lighting and camera angles. Operator-reviewed examples would then teach the detector which defects to flag. [NVIDIA's circuit-board example](https://developer.nvidia.com/blog/optimizing-semiconductor-defect-classification-with-generative-ai-and-vision-foundation-models/)

Open a station to see the inspection evidence alongside the machine readings.

<p align="center">
<img src="docs/shots/station-live.jpg" width="100%" alt="Seal Press S3 station panel with the line camera, model view, confidence figures and the confidence chart crossing the threshold" />
</p>

- **Method tabs**: Video, Image, Sensor, Acoustic, Manual, None. The tab is the station's inspection method, and the view under it is that method's own: a live clip for the video model, one still per part for the image model (each its own frame of the clip, with the part a little moved, turned and re-lit, since no two parts arrive alike), a run chart against limits for a sensor, a spectrogram for the acoustic model, the belt with one part in twenty pulled off for an inspector, and the parts going by unchecked when nothing looks at them.
- **Line camera** with the classification window drawn on the part itself. [`public/feeds/tracks.json`](public/feeds/tracks.json) says where the part is in each clip, frame by frame, so the window follows the part, there is none when no part is in view, and a flagged part gets a second, smaller window on the flaw. *Use my camera* runs the overlay on your own device's camera, following the motion in the picture.
- **Overlay**: the patches of the picture that differ most from what the previous frames predicted. It is computed from the actual pixels, 32 × 18 patches per frame, so it follows whatever the camera sees.
- **Prediction error** per frame, as a running trace under the picture, with a line each time a new part arrives.
- **3D model** (the cube button on the picture): an orbitable model of the station and the camera's field of view. Its work surface shows the part with the detections drawn on it.
- **Quality confidence**, live, against the alert threshold, with a forecast of where the trend is heading.
- **Defect classes** with a probability for each.
- **Machine**: health, OEE with its three factors, and the component readings.
- **What this station touches**: how many stations and halls a flaw starting here can reach, and the stations directly upstream and downstream with their current confidence.
- **Model**: encoder, head, what it was trained on, where it is registered and which table it writes to.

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
- **The backbone learns without labels and stays frozen.** A new station needs a small head and a few hundred labelled clips, not a defect library built up over months.
- **Prediction error is a signal in its own right.** A scene that doesn't look like normal production raises the prediction error even when nobody has given that defect a name yet.

V-JEPA 2 helps assess how a process unfolds, while detectors such as YOLOv8 show exactly where a component is missing or damaged.

**Assembly inspection.** YOLOv8 marks a missing screw and a broken terminal as connectors cross the inspection belt.

![Real conveyor footage with a missing screw and broken terminal marked by YOLOv8](docs/shots/connector-inspection.gif)

**Press stroke.** OpenCV tracks the edge of the press tool as it moves.

![Real press footage with the moving tool edge and position tracked by OpenCV](docs/shots/press-motion.gif)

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

1. **Predicted (blue).** Confidence on Seal Press S3 is still above the threshold but trending toward it. Inspektor says so ahead of time; here, several minutes ahead.
2. **Below threshold (red).** S3 crosses 0.80. The station turns red and its hall is outlined in red. An event is logged, the incident opens in the left rail, and the at-risk figure in the rail starts to climb.
3. **Exposed downstream (amber).** Every station fed by S3 is flagged before it shows a problem of its own. Shortly after, the leak test in the next hall confirms it and turns red too.

<p align="center">
<img src="docs/shots/plant-alert.jpg" width="100%" alt="Plant view: Assembly and Test below threshold, Dispatch exposed, the route of the flaw marked back to the supplier lot" />
<br/><sub>One bad station in Assembly. Everything downstream is flagged as exposed before it has produced a single bad reading, and the route of the flaw is marked on the plan like a highlighter, back to the supplier lot it came from.</sub>
</p>

The threshold is one slider in the top bar (desktop only). Move it and every node on the map re-evaluates.

The same view scales to a bad day. Here three unrelated incidents are running at once: spindle wear on a lathe in Machining, an air-pressure sag from Utilities, and the seal problem in Assembly.

<p align="center">
<img src="docs/shots/multi-incident.jpg" width="100%" alt="Plant view with three simultaneous incidents across five halls" />
</p>

## One flaw, the whole plant

This is the part of the product we care most about. A flaw is small where it starts and expensive where it ends, and what turns one into the other is the way a plant is connected.

In the seal incident the cause is a seal lot that is 2 Shore A softer than usual. It is inside tolerance, so incoming QC passes it. Then:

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
<img src="docs/shots/ripple.jpg" width="100%" alt="Ripple page: timelines for the plant, each hall and each machine on one clock, two flaws stepping from lane to lane, and beside them the open faults ranked by what fixing each one saves" />
</p>

- **Fix first.** Every open fault, ranked by the money that fixing it saves. Each one shows how much of that is at risk already, what the fix costs at its source, the first action and who owns it, a button that approves the fix from here, and one into the case. Approving sends every action in the case (on the Databricks App they are written to `app.approvals`, as from the case file), and the lanes clear in the order the flaw travelled. It also says how many of the drifting machines trace back to that one fault, and where two faults land on the same machine: their drifts add up there, so a machine can be past its limit only because of both. Picking a fault shows its prices and its route below. Once a fault is fixed it moves to *Fixed today* with the money kept.
- **Three sets of timelines, one clock.** The plant has two lanes: its quality index and the money at risk. Every hall has a lane that follows its worst machine. Every machine has a lane where red is the product drifting from its own normal and the thin line under it is the machine doing the same. A flaw starts in one machine lane, lifts its hall lane, then moves the plant lanes. A line joins the moments it landed at each machine, and each stop is numbered to match the list beside it.
- **The tiers agree on when.** A machine's lane colours at the moment the flaw's route arrives there and stays coloured until the machine is back inside its normal; noise on a healthy machine leaves no mark. A hall's lane is the outline of its machines' lanes. Every stop sits on the clock where it happened, in the order of the list: a check that passed the parts is an outlined stop with no stain in its lane, and the field is the last stop, where its complaints are linked and the money at risk jumps. After a fix the stops stay where they were and turn green as each machine clears.
- **Zoom between them.** *Follow the flaw* opens each hall into its machines as the flaw reaches it. *Plant*, *Halls* and *Machines* show one tier at a time, and any hall opens or closes on a click. Moving the pointer across the chart reads every lane at that moment.
- **What has not happened yet.** To the right of *now*: a lane that is off its normal stays tinted, darker when it is past its limit; hatching on lanes that are still fine but have suspect pumps on their way; an arrow where a breach is predicted; and the money at risk climbing to the full exposure if nothing is done.
- **Replay.** Plays the incident back from the calm before it. Opening the page while a flaw is already travelling plays it once, quickly.
- **The same flaw, four prices.** What it costs per unit to stop it at each stage: SEK 9 at the dock, SEK 140 at the press, SEK 620 at leak test, SEK 1,800 in the field. That is 200× between the first place it could be caught and the last.
- **Where a flaw would spread furthest.** Every station ranked by how much of the plant sits downstream of it. The same thing is available on the map: hover any station to see what it feeds.

<p align="center">
<img src="docs/shots/hover-reach.jpg" width="100%" alt="Hovering a station on the plant view inks everything it feeds downstream" />
<br/><sub>Hovering one mill in Machining: 20 machines in four more halls, then the customer.</sub>
</p>

## Inspection plan: how each station is watched

Not every station needs a camera. The **Inspection plan** page is the plant's control plan made live. Each station has:

- **A method.** A video model sees what only shows in motion, like a seal going in off-axis as the press comes down. An image model sees the finished surface. A sensor rule checks one measured value: weight, laser dimension, hardness, torque or leak rate. There's also acoustic, manual sampling, or nothing.
- **Its own alert limit.** Every station starts at the standard 0.80. The slider in the top bar shifts every station's limit at once.

**A method only sees some flaws, and that is what makes the plan matter.** The page shows where each incident is caught under the current plan, and what it would cost without that one check. Take the camera off Seal Press S3 and the soft-seal incident is caught at the leak test instead: SEK 255k rather than SEK 13k. Turn off the leak test as well and it reaches customers: SEK 2.12M. Machine-side faults (spindle, compressed air) are caught by telemetry whatever the plan.

**Suggest a plan** picks, for each station, the method whose expected yearly saving beats its cost by the most. The saving is based on the station's throughput, the flaw rate, how much of a flaw that method sees on that kind of equipment, and how much a flaw costs if it gets past this station to the next inspection gate. The assumptions (operating hours, the cost of a flaw that reaches a customer, what each method costs) are editable at the bottom of the page; a station's defect rate is not one of them. The method and the limit can also be set at the top of each station's sheet, where choosing a method switches the view to that method's own, and the case file says where the current plan catches the incident.

**The yearly figures are each station's own, and they move.** A station's defect rate is its share of the plant-wide rate, worked out every couple of seconds from what its own inspection flags on the line: its normal running, weighed with the last two minutes. So an incident raises that station's bad parts and what its inspection avoids while it lasts. A method's price is for a station of typical throughput; the share of it that is compute, or an inspector's time, follows the parts the station is handling. A defect rate is a reading, not a setting: nobody can type one, and the only thing that stands in for the line's reading is the rate measured in Databricks, once those are loaded. The plant-wide totals the demo quotes are the plan's model on its default assumptions, and do not move with the line ([`src/sim/planLive.ts`](src/sim/planLive.ts)).

The plan is kept in the browser. `?policy=default` starts from the default plan, for recording a demo.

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
<img src="docs/shots/recovered.jpg" width="100%" alt="Plant view back to nominal after approval, with SEK 2.38M added to saved through quality control" />
</p>

**Report** puts the shift on paper. The page takes one reading of the plant and lays it out as A4 pages: the shift at a glance, then each incident with its route, its cost, its evidence and the actions waiting for a signature, then the machines to watch, the event log and where the numbers come from. **Download PDF** writes those same pages to a file. The PDF is built in the browser, with the fonts embedded and the text searchable, so nothing is sent anywhere to make it.

**Edit** lets a person write on the report before it goes out. The passages that can be rewritten are shaded on the page; click one and type, and the pages are laid out again as you go. A remark can be added to the summary and to each incident, and an incident page or the last section can be left out. Only words can be changed: figures, readings and the chart stay as measured, and the foot of each page says how many passages were written by hand. The changes are in the PDF, and are gone after a reload.

<p align="center">
<img src="docs/shots/report.jpg" width="100%" alt="Report page: the shift quality report shown as paper pages, with a contents list and a Download PDF button" />
</p>

<p align="center">
<img src="docs/shots/report-pages.jpg" width="100%" alt="The four pages of the downloaded PDF: shift summary, the incident over two pages, and machines, events and sources" />
<br/><sub>The downloaded file, page by page. A sample is in <a href="docs/sample-quality-report.pdf"><code>docs/sample-quality-report.pdf</code></a>.</sub>
</p>

## Customers: every mail tied to the line

The **Customers** page starts from the other end: what customers write. It is laid out like a mail client that knows the plant.

- **Inbox**, on the left: every customer mail, newest first, each with the station it points at. A red mark means an incident is open at that station.
- **The open mail**, in the middle: who wrote it, the station it points at, the open incident if there is one, the pump it is about (product, serial number, the day it shipped, and for a seal complaint the seal lot), then the mail itself, in English too if it was not, and a reply. A mail that opened a support case carries the case's number. Click any mail to open it. *Draft a reply* writes one in the customer's own language; a person sends it.
- **The plant**, on the right: a small plan with a square on each station customers point at and the number of mails, a table of those stations with most mails first, and for the station in question what customers say about it, what watches it today, and where to start improving it. A square or a table row narrows the inbox to that station.

Databricks AI has read each text as it arrived. **`ai_gen`** puts it in English, whatever language it came in. **`ai_classify`** picks the step of the line the complaint points at, from the plant's own process steps: a leak at the shaft seal points at seal pressing, vibration at high speed points at rotor balancing. **`ai_gen`** also says in one sentence what the customers pointing at a step report. The rest is ordinary SQL: the serial number in the mail, that pump's product and ship date, the seal lot built into it, and the lot's supplier.

**A new mail is read while you watch.** *New mail* opens an empty one; type or paste what a customer wrote, in any language, or pick an example. `ai_classify` names its language and its station in about four seconds, and the mail lands on the plan of the plant. A moment later `ai_gen` has it in English with a reply drafted in the customer's language. If it points at a station with an open incident, the mail says which.

**Where the data lives.** The reading is a pipeline step, so the page opens at once: [`server/pipeline/feedback_read.sql`](server/pipeline/feedback_read.sql) reads `crm.support_cases` and `crm.customer_mails` into `silver.customer_feedback_read`, and [`feedback_steps.sql`](server/pipeline/feedback_steps.sql) writes the sentence per step. The page asks for the result with [`server/queries/feedback_to_line.sql`](server/queries/feedback_to_line.sql); a new mail goes through [`feedback_read_one.sql`](server/queries/feedback_read_one.sql) and [`feedback_reply_one.sql`](server/queries/feedback_reply_one.sql). *Powered by Databricks*, next to the page title, prints all five. In the hackathon workspace that is 52 mails in six languages, pointing at twelve stations; 17 point at Seal Press S3, and 15 of those pumps carry a seal from one supplier, the same 17 and 15 the case file cites. The mails in `crm.customer_mails` are demo data written for this ([`customer_mails.sql`](server/pipeline/customer_mails.sql)), as a customer would write them: who they are, which pump, what is wrong and what they want done. Each is about a pump that is in the workspace: the product it names (PMP-200, PMP-300 or PMP-400) is that serial's product in `mes.units`. Twenty of them are the mails behind the 20 support cases that were already in the workspace, and take their serial and warranty cost from the case; for the other 32, `erp.units_shipped` has the pump going to that customer's country and line of business before the mail was sent.

Off Databricks the page shows a saved copy of that result ([`feedback.snapshot.json`](src/data/feedback.snapshot.json)), and a new mail is read by keyword rules that stand in for the model; the open mail says so. To run it live from a laptop: `npm run server` in one terminal, `npm run dev` in another, and open the page with `?agent=genie`.

**Saved answers.** Some answers do not wait on a model. A mail already in the inbox gets a reply Databricks wrote earlier with the same prompt ([`replies.snapshot.json`](src/data/replies.snapshot.json)), and the detective's first suggested question, *Which part of the line has the most faults?*, gets the answer Genie gave to it ([`genie.snapshot.json`](src/data/genie.snapshot.json)): its text, its query and its rows. Each shows after three seconds, on Databricks and off it. On Databricks a mail typed in and any other question go to Databricks as they are asked. Off Databricks the detective's other suggested questions, and the questions Genie offered under each, get Genie's saved answers from the same file; the example mails have a saved translation and reply ([`example-replies.snapshot.json`](src/data/example-replies.snapshot.json)); and a question with no saved answer is answered from the simulation, with no query under it, since none ran.

## Intended effect

| | Today | With Inspektor |
|---|---|---|
| **Where a defect is first seen** | At end-of-line test, or by the customer | At the station that causes it |
| **When** | After the fact, often once warranty claims pile up | Before the threshold is crossed |
| **How far it has spread** | Unknown until someone traces serial numbers by hand | Counted: units in WIP, units in the field, exposure in SEK |
| **Root cause** | A cross-functional hunt through MES, ERP, CRM and spreadsheets | Ranked hypotheses, each with its evidence and source table |
| **Support tickets** | A separate queue, in several languages | Translated, tagged and linked to the lot that caused them |
| **Machine condition** | Maintenance finds out when the machine stops | Health and component readings next to the product they affect |
| **The fix** | Emails and meetings | A list of actions with owners, approved in one click and logged |
| **What quality control is worth** | Argued about at budget time | A running SEK total: lost, at risk, saved |

For the seal incident this adds up to **SEK 2.38M** of warranty and scrap exposure avoided. Inspektor reports value the same way every time: in money, per incident, on the same screen as the alert.

## How easily it applies to your plant

**1. A plant is a config file.** The whole plant — eight halls, 40 machines, the conveyors and utility lines between them — is described as data in [`src/data/plant.ts`](src/data/plant.ts). A station is one entry and a conveyor is one line:

```ts
// a station: where it is, what it makes, what the model can call out (trimmed)
{ id: 'D2', hall: 'D', name: 'Seal Press S3', code: 'S3', kind: 'press', part: 'seal', equip: 'press',
  x: 440, y: 175, baseline: 0.971, health: 0.972, uph: 88,
  classes: ['ok', 'seal_misaligned', 'lip_fold', 'seal_missing'] }

// a link: what feeds what
{ from: 'D1', to: 'D2' }
```

Two more tables say what a part is worth as it leaves each station and which stations are inspection gates. Exposure downstream, the hall roll-ups, the route of a flaw, the line weights and the money figures all follow from those links and values. Nothing about the map is specific to pumps.

**2. It needs a camera, not an integration project.** The visual signal comes from a standard camera pointed at the process. Machine telemetry and MES data make the detective smarter, but the map is useful before any of that is connected.

**3. Train for the checks that need it.** Stations that check how a process moves can share the frozen [V-JEPA 2][vjepa2] video encoder and train a small classifier on labelled cycles. A finished-part inspection can start with a still image or a visual measurement.

**4. It runs where the data already lives.** Inspektor is built to run inside the manufacturer's own Databricks workspace, under Unity Catalog, so production and customer data are never copied to an outside system.

**5. Start with one node.** One camera on your worst process is already a product. Add stations as you go and the map grows with them.

The app has an **Architecture** page that draws this design box by box. Click a box for its role; while a flaw is live, its path through the system lights up, and after approval so does the write-back to MES, ERP and CRM.

<p align="center">
<img src="docs/shots/architecture.jpg" width="100%" alt="Architecture page: cameras and systems of record feeding a governed lakehouse, a ripple engine and detective agent, and a human approval step before write-back" />
</p>

The diagram follows a motion check from the camera to the case file. Image and measurement checks can record findings in the same tables.

```mermaid
flowchart LR
  subgraph floor["Factory floor"]
    cam["Cameras<br/>one per critical process"]
    mach["Machines<br/>telemetry"]
  end
  biz["MES · ERP · CRM"]
  subgraph dbx["The manufacturer's Databricks workspace"]
    enc["Video encoder<br/>frozen, shared"]
    probe["Per-station head<br/>classes + prediction error"]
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

| Part of Inspektor | Databricks building block |
|---|---|
| A motion check and its confidence score | Video encoder plus per-station head on Model Serving; inference events land in a Delta table |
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

It opens in dark mode and works on a phone. Every push to `main` rebuilds and republishes it through [`.github/workflows/pages.yml`](.github/workflows/pages.yml).

Or run it locally:

```bash
npm install
npm run dev        # http://localhost:5291
npm run build      # static bundle in dist/
```

### Three-minute tour

**Let the app tell it.** *Scenarios → The demo → Run* (or `?demo` in the address) plays the whole seal story by itself, in about two and a half minutes: the problem on a title card, what late costs, the lot arriving and being caught at the press, how far it got, the case file with two of its claims run on the SQL warehouse, the Customers page with a new mail read live, the approval, and a closing card with what it saved. A line under the picture says what is happening, and next to it what Databricks just did, with the rows and the seconds as each call comes back. `Space` holds it, `→` moves on, `Esc` leaves it. The demo never approves by itself: at that step it waits, and `→` or the *Approve* button is the person approving. Off Databricks it runs on saved results and says so.

**Or one flaw, from where it starts to where it is fixed.** *Scenarios → Seal seating anomaly → Start* plays that scenario as a walk of about two minutes: the incoming check that passes the lot, the press where the camera catches it, the route it takes through the leak test and rework to the customers, the same flaw on the Ripple page's timelines with every stop and its price, and then the fix, approved from *Fix first* on the Ripple page, with the lanes clearing and the plant back to normal. Space holds it, → moves on and is the approval when it waits for one, Esc leaves it. The number key `1` still starts the flaw on its own, with nothing told.

The same story by hand:

1. **Load the page.** It opens on the supply chain with the plant beside it, calm, nothing at risk. Scroll in to the plant. Hover a station in Hall A to show how much of the plant it feeds.
2. **Watch Seal Press S3.** It gets a blue *breach predicted* chip, then turns red. Amber spreads downstream, and the route of the flaw is marked back to the supplier lot.
3. **Read the rail.** The cause is a seal lot that passed incoming QC. Nothing was out of spec.
4. **Scroll into Seal Press S3.** The camera plays on the machine: product in red, machine health normal, so the cause is the material. Click it for the full sheet and the **3D model**.
5. **Ripple view.** The incident plays back on three sets of timelines: one machine, then its hall, then the plant's money at risk. *Fix first* says what fixing it saves and what to do first. Then the price ladder: 200× between the dock and the field.
6. **Customers.** Every mail, read by Databricks AI and tied to a station. Seventeen point at Seal Press S3, the same machine that is red on the map, and fifteen of those pumps carry a seal from one supplier. **New mail**, the Swedish example, **Read with Databricks**: a new complaint lands on the same station, names the open incident, and gets a reply drafted in Swedish.
7. **Open case.** Walk through the evidence and the SEK 2.38M exposure, then **Approve**. S3 recovers and *Saved through quality control* jumps by the same amount.
8. **Architecture.** The same flaw's path through the system, and the write-back after approval.
9. **Report.** The same shift as a PDF: download it and open the incident page with its signature line.
10. **Compressed air (`4`).** A compressor filter clogs and five machines in Assembly drift together: the machine-side version of the same story. Start it while the seal flaw is still open and the Ripple page ranks the two.

| Key | Action |
|---|---|
| `1` `2` `3` `4` | Start a scenario: seal, spindle, oven, compressed air |
| `D` | Open the scenarios panel |
| `R` | Reset |
| `F` | Fit the whole plant |
| `Esc` | Close the sheet, then step up one altitude |
| `T` | Switch between light and dark mode |

On a phone, use **Scenarios** in the top bar.

URL flags: `?demo` starts the demo; `?auto=0` opens with no scenario running; `?theme=light` or `?theme=dark` picks the colour scheme; `?policy=default` resets the inspection plan.

### Where to change things

| File | What it holds |
|---|---|
| [`src/data/plant.ts`](src/data/plant.ts) | Company name, halls, machines, conveyors, utility lines, suppliers and customers, component readings per machine type |
| [`src/data/scenarios.ts`](src/data/scenarios.ts) | Incidents: which stations they hit, the ripple steps, the cost ladder, evidence, actions, answers, support cases |
| [`src/data/policy.ts`](src/data/policy.ts) | The inspection plan: methods, what each method sees, the default plan, where an incident is caught, the suggested plan |
| [`src/data/feedback.ts`](src/data/feedback.ts) | The process steps a customer complaint can point at, with the station and the first improvement for each |
| [`server/pipeline/`](server/pipeline) | What runs before the app: the demo's customer mails, and the two statements in which Databricks AI reads every case and mail (`ai_gen`, `ai_classify`) |
| [`server/queries/`](server/queries) | What the app runs on the SQL warehouse, by name: the evidence checks, the defect rates, the Customers page, and the reading of one new mail |
| [`src/agent/feedback.ts`](src/agent/feedback.ts) | Loads the customer feedback and reads a new mail: on the warehouse when it can, from the saved copy and stand-in rules when it cannot |
| [`src/data/feeds.ts`](src/data/feeds.ts) | The camera source for each station |
| [`public/feeds/tracks.json`](public/feeds/tracks.json) | Per clip: where the part is in each frame (keyed boxes), where a flaw on it is marked, and the clip times at which each new part's stretch begins |
| [`src/data/architecture.ts`](src/data/architecture.ts) | Boxes, arrows and tables on the Architecture page |
| [`src/sim/store.ts`](src/sim/store.ts) | Live plant state: product confidence, machine health, OEE, forecasts, downstream exposure |
| [`src/sim/line.ts`](src/sim/line.ts) | The line clock: when each part reaches each station. The belts on the map and every station view read it |
| [`src/sim/ripple.ts`](src/sim/ripple.ts) | Step states, routes along the conveyors, reach figures, money at risk, the ranking of open faults |
| [`src/sim/tape.ts`](src/sim/tape.ts) | The 20 minutes of history the Ripple page draws from: drift per machine, per hall and for the plant |
| [`src/sim/money.ts`](src/sim/money.ts) | How SEK figures are written |
| [`src/report/`](src/report) | The PDF report: what it says ([`data.ts`](src/report/data.ts)), how the pages are laid out ([`layout.ts`](src/report/layout.ts)), what a person has changed in it ([`edits.ts`](src/report/edits.ts)), and the writer that turns the pages into a file ([`pdf.ts`](src/report/pdf.ts)) |
| [`src/map/`](src/map) | The plant drawing, the camera and its four altitudes, each machine's card and the cameras playing in place on them |
| [`src/video/CameraFeed.tsx`](src/video/CameraFeed.tsx) | Line camera: the clip at its own speed, the window on the tracked part, the overlay computed from its pixels |
| [`src/video/MethodViews.tsx`](src/video/MethodViews.tsx) | The instruments of the methods that are not cameras: run chart, spectrogram, sampled belt, unchecked belt |
| [`src/video/StationTwin.tsx`](src/video/StationTwin.tsx), [`scenes.ts`](src/video/scenes.ts) | 3D station model and its work surface |
| [`src/pages/`](src/pages) | Ripple, Inspection plan, Customers, Architecture and Report |
| [`src/tour/`](src/tour) | The demo: the steps it plays and what it waits for ([`tour.ts`](src/tour/tour.ts)), and the cards, the line under the picture and the Databricks panel it puts on top of the app ([`Tour.tsx`](src/tour/Tour.tsx)) |
| [`src/panels/`](src/panels) | Rail, station panel and its method tabs ([`Inspection.tsx`](src/panels/Inspection.tsx)), case file, customer signals |
| [`src/styles.css`](src/styles.css) | The whole visual language; dark (default) and light are two token blocks at the top, the phone layout is one block at the bottom |

---

<sub>Built for the Diggibyte × Databricks AI Business Value Hackathon, December 2026.</sub>

[mck-auto]: https://www.mckinsey.com/industries/automotive-and-assembly/our-insights/how-ai-is-transforming-automotive-quality-operations
[mck-warranty]: https://www.mckinsey.com/business-functions/operations/our-insights/transforming-quality-and-warranty-through-advanced-analytics
[axion]: https://siliconangle.com/2024/03/12/ai-startup-axion-ray-raises-17-5m-enhance-technical-issue-detection-manufacturers/
[vjepa2]: https://github.com/facebookresearch/vjepa2
