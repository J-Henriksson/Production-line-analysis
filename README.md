<div align="center">
  <img src="docs/mark.svg" width="72" alt="Inspektor mark" />
  <h1>Inspektor</h1>
  <p>Catch manufacturing defects earlier and see which products, orders, and customers could be affected.</p>
  <p><b><a href="https://j-henriksson.github.io/Production-line-analysis-/">Explore Inspektor</a></b></p>
</div>

## What the cameras see

A camera over an assembly line can spot a missing screw. A camera on a press can follow how the tool moves. Each station runs the check that fits its job and keeps the frame or clip that supports the result.

```mermaid
---
config:
  flowchart:
    nodeSpacing: 16
    rankSpacing: 28
    wrappingWidth: 190
---
flowchart TD
  accTitle: Choosing a camera check
  accDescr: Use YOLOv8 for visible defects, OpenCV or V-JEPA 2 for motion, PatchCore for unusual surfaces, and gauges or code readers for dimensions and labels.
  camera(["What does the station need to check?"])
  camera --> parts["`**Missing or damaged parts**
  YOLOv8 finds visible defects`"]
  camera --> motion["`**Machine motion**
  OpenCV tracks tools
  V-JEPA 2 for complex cycles`"]
  camera --> surface["`**Unusual surfaces**
  PatchCore flags changes from known-good parts`"]
  camera --> measure["`**Dimensions and labels**
  Gauges and code readers verify the spec`"]
```

**Spot a missing or broken component.** YOLOv8 marks a missing screw and a broken terminal as real connectors cross an inspection belt. The close-up shows the exact spot flagged.

![Real conveyor footage with a missing screw and broken terminal marked by YOLOv8](docs/shots/connector-inspection.gif)

**Follow a press stroke.** The blue line follows the tool edge and shows how far it moves within this shot.

![Real press footage with the moving tool edge and position tracked by OpenCV](docs/shots/press-motion.gif)

See the clips in **Line camera** at **Assembly Visual QC** and **Rotor–Shaft Press**.

## From a defect to a decision

A fault caught at one station can affect an entire production lot. Inspektor brings camera evidence, machine readings, and production records onto one plant map so a quality lead can see where the issue began, which units are at risk, and where to intervene.

In the seal case, the plant view connects an assembly warning to downstream leak tests and traces the affected pumps back to one supplier lot. The case file shows the evidence and lets a quality lead review the proposed containment actions.

<p align="center">
<img src="docs/shots/ripple.jpg" alt="The Ripple view shows how a fault spreads and how much it puts at risk" width="100%" />
</p>

[Databricks design](databricks-mvp-plan.md) · [Sample quality report](docs/sample-quality-report.pdf)

<sub>Built for the Diggibyte × Databricks AI Business Value Hackathon.</sub>
