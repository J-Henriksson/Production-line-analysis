// Reference architecture for the production system. Nothing here is wired up:
// the prototype replays simulated data in the browser. This file describes the
// design the page draws.

export type Lane = 'site' | 'ingest' | 'lake' | 'reason' | 'act';

export interface ArchNode {
  id: string;
  lane: Lane;
  row: number; // vertical slot in its lane
  name: string;
  line: string; // one line under the name
  tech: string; // what it runs on
  role: string; // what it is for
  reads?: string[];
  writes?: string[];
  figure?: string; // typical load or latency
}

export interface ArchEdge {
  from: string;
  to: string;
  label?: string;
  kind?: 'data' | 'back' | 'watch';
}

export const LANES: { id: Lane; title: string; sub: string }[] = [
  { id: 'site', title: 'On site', sub: 'Plant floor and systems of record' },
  { id: 'ingest', title: 'See and ingest', sub: 'Turn video and records into events' },
  { id: 'lake', title: 'Lakehouse', sub: 'One governed copy of the truth' },
  { id: 'reason', title: 'Reason', sub: 'Link, trace, explain' },
  { id: 'act', title: 'Act', sub: 'People decide, systems follow' },
];

export const NODES: ArchNode[] = [
  // --- on site
  {
    id: 'cams', lane: 'site', row: 0, name: 'Line cameras', line: '37 fixed cameras, one per station',
    tech: 'IP cameras over RTSP, PoE, existing plant network',
    role: 'Watch every station continuously. No new sensors on the machines, no change to the line.',
    writes: ['RTSP video, 1080p'], figure: '37 streams',
  },
  {
    id: 'edge', lane: 'site', row: 1, name: 'Hall gateway', line: 'Cuts video into 4-second clips',
    tech: 'One small GPU box per hall (6 in total), runs offline if the link drops',
    role: 'Samples 16 frames at 4 fps, blurs faces, buffers up to 48 h and ships clips. Raw video never leaves the site unless a clip is flagged.',
    reads: ['RTSP video'], writes: ['clip + station id + timestamp'], figure: '~555 clips / min',
  },
  {
    id: 'plc', lane: 'site', row: 2, name: 'Machines and PLCs', line: 'Vibration, temperature, torque, alarms',
    tech: 'OPC UA from existing PLCs',
    role: 'Machine telemetry that explains what the cameras see: a chatter mark next to a rising spindle vibration.',
    writes: ['telemetry, 1 Hz'], figure: '40 machines',
  },
  {
    id: 'mes', lane: 'site', row: 3, name: 'MES', line: 'Test results, measurements, genealogy',
    tech: 'Existing MES database, read through change data capture',
    role: 'Says which serial was built from which batch, on which machine and shift, and how it tested.',
    writes: ['test_results', 'cmm_measurements', 'unit_genealogy'],
  },
  {
    id: 'erp', lane: 'site', row: 4, name: 'ERP', line: 'Supplier lots, orders, shipments',
    tech: 'Existing ERP, read through change data capture',
    role: 'Ties a part to its supplier lot and a finished pump to the customer it shipped to.',
    writes: ['supplier_lots', 'production_batches', 'units_shipped'],
  },
  {
    id: 'crm', lane: 'site', row: 5, name: 'Support desk', line: 'Customer cases in four languages',
    tech: 'Existing CRM, read through its API',
    role: 'The last place a flaw shows up, and the most expensive. Free text in Swedish, Norwegian, Danish and English.',
    writes: ['support_cases'], figure: '~60 cases / month',
  },

  // --- see and ingest
  {
    id: 'encoder', lane: 'ingest', row: 1, name: 'Video encoder', line: 'One shared model for every camera',
    tech: 'V-JEPA 2 on Model Serving (GPU), autoscaled',
    role: 'Turns each clip into an embedding and a prediction-error map: how far the clip is from what the model expected to see. It is never retrained per station.',
    reads: ['clips'], writes: ['embedding (1024-d)', 'patch error map'], figure: 'p50 38 ms',
  },
  {
    id: 'probes', lane: 'ingest', row: 2, name: 'Station probes', line: 'A small head per station',
    tech: '37 light classifiers registered in Unity Catalog, CPU serving',
    role: 'Read the embedding and name what is wrong: seal_misaligned, chatter_marks, under_cure. A new defect class needs about 300 labelled clips.',
    reads: ['embedding'], writes: ['vision.inference_events'], figure: 'p50 4 ms',
  },
  {
    id: 'stream', lane: 'ingest', row: 3, name: 'Event stream', line: 'Inference events and telemetry',
    tech: 'Streaming ingest into Delta, exactly-once',
    role: 'Lands every camera verdict and machine reading within seconds, keyed by station and time.',
    reads: ['inference events', 'telemetry'], writes: ['bronze.inference_events', 'bronze.machine_telemetry'], figure: '~2,950 events / min',
  },
  {
    id: 'connect', lane: 'ingest', row: 4, name: 'Record sync', line: 'MES, ERP and CRM, changes only',
    tech: 'Lakeflow Connect, change data capture',
    role: 'Keeps a live copy of the systems of record without loading them. No nightly exports.',
    reads: ['MES', 'ERP', 'CRM'], writes: ['bronze.mes_*', 'bronze.erp_*', 'bronze.crm_cases'], figure: 'lag under 2 min',
  },

  // --- lakehouse
  {
    id: 'bronze', lane: 'lake', row: 1, name: 'Bronze', line: 'Everything as it arrived',
    tech: 'Delta tables and a volume for flagged clips',
    role: 'Raw, append-only, replayable. Flagged clips are kept as evidence; the rest expire after 48 h.',
    writes: ['inference_events', 'machine_telemetry', 'mes_*', 'erp_*', 'crm_cases', 'clips (volume)'],
  },
  {
    id: 'silver', lane: 'lake', row: 2, name: 'Silver', line: 'Cleaned, translated, keyed the same way',
    tech: 'Lakeflow declarative pipelines, AI Functions for text',
    role: 'One id for a unit, a batch, a lot, a station. Support text is translated, and the symptom and serial number are pulled out of it.',
    reads: ['bronze.*'], writes: ['units', 'batches', 'lots', 'stations', 'station_quality_1m', 'support_cases_en'],
  },
  {
    id: 'gold', lane: 'lake', row: 3, name: 'Gold', line: 'The genealogy graph',
    tech: 'Delta tables, refreshed every minute',
    role: 'The join that makes the product work: serial → batch → supplier lot, machine, shift → customer. Every station, part and complaint becomes a node in one graph.',
    reads: ['silver.*'], writes: ['genealogy_edges', 'station_links', 'incident_evidence', 'exposure_by_stage'], figure: '1.9 M edges',
  },

  // --- reason
  {
    id: 'mlflow', lane: 'reason', row: 0, name: 'MLflow', line: 'Every model call and agent step is traced',
    tech: 'MLflow tracing, evaluation and model registry',
    role: 'The audit trail for the AI itself: which model version said what, on which clip, and how the agent reached its answer.',
    reads: ['encoder', 'probes', 'agent'], figure: '100 % of calls traced',
  },
  {
    id: 'ripple', lane: 'reason', row: 2, name: 'Ripple engine', line: 'Where a flaw goes next',
    tech: 'Scheduled job over the genealogy graph',
    role: 'Walks the graph downstream from a drifting station: which stations will see these parts, when, how many units, and what it costs at each stage.',
    reads: ['gold.station_links', 'gold.genealogy_edges', 'station_quality_1m'], writes: ['gold.ripple_paths', 'gold.exposure_by_stage'], figure: 'recomputed every 60 s',
  },
  {
    id: 'agent', lane: 'reason', row: 3, name: 'Detective agent', line: 'Ranks suspects, cites its sources',
    tech: 'Agent on Databricks, tools: SQL, graph walk, document search',
    role: 'Tests each suspect (lot, machine, shift, setting) against all sources, ranks them, and drafts the 8D report. Every sentence points at a table.',
    reads: ['gold.*', 'ripple_paths', 'past 8D reports'], writes: ['incident_evidence', '8D draft'], figure: 'first answer in ~40 s',
  },
  {
    id: 'docs', lane: 'reason', row: 4, name: 'Plant memory', line: 'Past 8D reports and work instructions',
    tech: 'Vector Search over documents in a Unity Catalog volume',
    role: 'Lets the agent say “this looks like the 2025 seal issue” and reuse the fix that worked.',
    writes: ['similar past cases'], figure: '1,240 documents',
  },

  // --- act
  {
    id: 'state', lane: 'act', row: 0, name: 'Case store', line: 'Incidents, approvals, audit',
    tech: 'Lakebase (Postgres), synced back to Delta',
    role: 'Holds the working state of every case with millisecond reads for the app, and a permanent record of who approved what.',
    reads: ['app'], writes: ['incidents', 'approvals', 'audit_log'],
  },
  {
    id: 'app', lane: 'act', row: 2, name: 'Inspektor', line: 'This application',
    tech: 'Databricks App, signs in with the plant’s own accounts',
    role: 'Plant map, ripple view and case files for quality engineers and shift leads. Runs inside the customer’s workspace; data does not leave it.',
    reads: ['gold.*', 'ripple_paths', 'case store'], figure: 'refresh 2 s',
  },
  {
    id: 'approve', lane: 'act', row: 3, name: 'Approval', line: 'A named person signs',
    tech: 'Role-based, enforced by Unity Catalog groups',
    role: 'Nothing is sent to a machine, a supplier or a customer until the quality lead approves it. The AI recommends; people decide.',
    reads: ['recommended actions'], writes: ['signed approval'],
  },
  {
    id: 'writeback', lane: 'act', row: 4, name: 'Write-back', line: 'Holds, quarantines, notices',
    tech: 'Lakeflow jobs calling MES, ERP and CRM APIs',
    role: 'Puts the decision where the work happens: a hold in MES, a quarantined lot in ERP, a service notice in CRM, an 8D report in the workspace.',
    reads: ['signed approval'], writes: ['MES hold', 'ERP quarantine', 'CRM notice', '8D report'],
  },
  {
    id: 'bi', lane: 'act', row: 5, name: 'Management view', line: 'Dashboards and plain-language questions',
    tech: 'AI/BI dashboards and Genie on the gold tables',
    role: 'Cost of poor quality, time to root cause and supplier scorecards for the plant manager, from the same governed tables.',
    reads: ['gold.*'],
  },
];

export const EDGES: ArchEdge[] = [
  { from: 'cams', to: 'edge' },
  { from: 'edge', to: 'encoder', label: 'clips' },
  { from: 'encoder', to: 'probes' },
  { from: 'probes', to: 'stream' },
  { from: 'plc', to: 'stream' },
  { from: 'mes', to: 'connect' },
  { from: 'erp', to: 'connect' },
  { from: 'crm', to: 'connect' },
  { from: 'stream', to: 'bronze' },
  { from: 'connect', to: 'bronze' },
  { from: 'bronze', to: 'silver' },
  { from: 'silver', to: 'gold' },
  { from: 'gold', to: 'ripple' },
  { from: 'gold', to: 'agent' },
  { from: 'ripple', to: 'agent' },
  { from: 'docs', to: 'agent' },
  { from: 'ripple', to: 'app' },
  { from: 'agent', to: 'app' },
  { from: 'app', to: 'state' },
  { from: 'app', to: 'approve' },
  { from: 'approve', to: 'writeback' },
  { from: 'gold', to: 'bi' },
  { from: 'writeback', to: 'mes', kind: 'back', label: 'decisions go back to the systems of record' },
  { from: 'mlflow', to: 'agent', kind: 'watch' },
];

/** The route one detected flaw takes through the system, in order. */
export const FLAW_PATH = ['cams', 'edge', 'encoder', 'probes', 'stream', 'bronze', 'silver', 'gold', 'ripple', 'agent', 'app', 'approve', 'writeback'];

export const TABLES: { layer: 'bronze' | 'silver' | 'gold'; name: string; grain: string; fresh: string }[] = [
  { layer: 'bronze', name: 'inference_events', grain: 'one row per clip per camera', fresh: '5 s' },
  { layer: 'bronze', name: 'machine_telemetry', grain: 'one row per machine per second', fresh: '5 s' },
  { layer: 'bronze', name: 'mes_test_results', grain: 'one row per test per unit', fresh: '2 min' },
  { layer: 'bronze', name: 'erp_supplier_lots', grain: 'one row per received lot', fresh: '2 min' },
  { layer: 'bronze', name: 'crm_cases', grain: 'one row per support case', fresh: '2 min' },
  { layer: 'silver', name: 'units', grain: 'one row per serial number', fresh: '1 min' },
  { layer: 'silver', name: 'station_quality_1m', grain: 'one row per station per minute', fresh: '1 min' },
  { layer: 'silver', name: 'support_cases_en', grain: 'case with translation, symptom, serial', fresh: '2 min' },
  { layer: 'gold', name: 'genealogy_edges', grain: 'serial → batch → lot, machine, shift, customer', fresh: '1 min' },
  { layer: 'gold', name: 'ripple_paths', grain: 'one row per flaw per station it reaches', fresh: '1 min' },
  { layer: 'gold', name: 'exposure_by_stage', grain: 'suspect units and SEK per stage', fresh: '1 min' },
  { layer: 'gold', name: 'incident_evidence', grain: 'one row per claim, with its source table', fresh: 'on change' },
];
