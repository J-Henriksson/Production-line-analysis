# Camera-feed clip credits

Clips come from Pexels and ConveyorAD. Pexels and CC0 clips are credited here as a courtesy. Clips were trimmed, scaled to 960x540, stripped of
audio and re-encoded (H.264, a keyframe every 15 frames and no B-frames, so the player can jump to any part's footage at once). Each has a
half-size copy, `<key>-sm.mp4` (480x270, the same frames at the same times), which the camera tiles on the map play. `thermal-oven` and `thermal-test` are **recoloured derivatives** (false-colour
"thermal camera" look made with ffmpeg) and do not show real temperature data.

Authors without a Pexels username are listed by profile handle (pexels.com/@handle) with their display name.

| key | title | author | source page | licence | processing |
|---|---|---|---|---|---|
| `dock` | Close up on Parcels on Sorting Lane | thanh-van-66738811 (Thanh Văn) | https://www.pexels.com/video/close-up-on-parcels-on-sorting-lane-10472351/ | Pexels | trimmed |
| `bench` | ConveyorAD connector passages | Alexandre Leclerc | https://huggingface.co/datasets/ALeclerc/ConveyorAD | CC BY 4.0 | cropped, color balanced, slowed and annotated with YOLOv8n detections |
| `robot` | Advanced Robotics in Automated Factory | theonlyabdulla | https://www.pexels.com/video/advanced-robotics-in-automated-factory-32386590/ | Pexels | trimmed |
| `robot-2` | Advanced Industrial Automation Machine in Action | theonlyabdulla | https://www.pexels.com/video/advanced-industrial-automation-machine-in-action-32386601/ | Pexels | slowed to 0.75x (6.1 s source) |
| `lathe` | turning steel on a cnc machine | daniel-smyth-83914874 (Daniel Smyth) | https://www.pexels.com/video/turning-steel-on-a-cnc-machine-19791092/ | Pexels | slider drift cancelled with a counter-moving crop (1.19x zoom); 30->25 fps retime |
| `mill` | Cnc Machine Tool Cutting Metal With Coolant Spray | frank-diego-3654539 (frank Diego) | https://www.pexels.com/video/cnc-machine-tool-cutting-metal-with-coolant-spray-5998850/ | Pexels | stabilised (5 % zoom); 30->25 fps retime |
| `cmm` | Manufacturing | distill | https://www.pexels.com/video/manufacturing-852341/ | CC0 | 30->25 fps retime |
| `wash` | Inside View of Industrial Washing Machine | nova-lv-155338973 (Nova lv) | https://www.pexels.com/video/inside-view-of-industrial-washing-machine-30183206/ | Pexels | 30->25 fps retime |
| `paint` | Close-up View of Spray Painting | tladifotografi | https://www.pexels.com/video/close-up-view-of-spray-painting-11595344/ | Pexels | trimmed |
| `press` | Hydraulic Press Demonstration with Metal Plates | Aksinfo7 | https://www.pexels.com/video/hydraulic-press-demonstration-with-metal-plates-29564687/ | Pexels | trimmed and annotated with OpenCV template tracking |
| `assembly` | Precision Motorcycle Engine Assembly Process | emrulkausar | https://www.pexels.com/video/precision-motorcycle-engine-assembly-process-30283096/ | Pexels | trimmed |
| `assembly-2` | Motorcycle Engine Assembly in Factory | emrulkausar | https://www.pexels.com/video/motorcycle-engine-assembly-in-factory-30283097/ | Pexels | stabilised (4 % zoom) |
| `packaging` | Packaging Machine | pixabay | https://www.pexels.com/video/packaging-machine-855859/ | CC0 | 30->25 fps retime |
| `thermal-oven` | Furnace Fire in Industrial Setting | diego-castro-calderon-531372879 (Diego Castro Calderon) | https://www.pexels.com/video/furnace-fire-in-industrial-setting-35069292/ | Pexels | RECOLOURED: stabilised, 320x180 soft-focus, inferno false colour; 30->25 fps retime |
| `thermal-test` | Efficient Motorcycle Engine Assembly in Factory | emrulkausar | https://www.pexels.com/video/efficient-motorcycle-engine-assembly-in-factory-32305283/ | Pexels | RECOLOURED: stabilised, 320x180 soft-focus, synthetic heat mask, inferno false colour; 30->25 fps retime |

## Inspection footage

The `bench` feed and README connector animation use Alexandre Leclerc’s [ConveyorAD](https://huggingface.co/datasets/ALeclerc/ConveyorAD) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The clean connector is from `OK/nominal/exp_20250812_152333` (camera 0). The missing screw is from `NOK/nominal/1/exp_20250812_152838` (camera 0). The broken terminal is from `NOK/nominal/3/exp_20250812_153945` (camera 2). The overlays show YOLOv8n predictions. The model was fine-tuned on other passages from the dataset, including some with the same physical connectors. These clips illustrate the output. Assessing generalization requires a split by physical connector.

The press feed and README press animation show the platen edge tracked by OpenCV template matching. The guide displays relative position within this shot. It does not use force measurements or a calibrated stroke length.

## Part tracks

`tracks.json` holds, for each clip, where the workpiece is in the frame over time (boxes keyed by clip time), where a flaw on it is marked, and the clip times at which each new part's stretch of footage begins. The boxes were keyed by hand and with colour and template tracking against the footage, then checked frame by frame. They are annotations of these clips for the demo overlay, not the output of a trained detector. In the `bench` clip the passes that carry burned-in defect marks are listed under `flaw`; the app plays them for the parts a station flags and the clean pass for the parts it passes.
