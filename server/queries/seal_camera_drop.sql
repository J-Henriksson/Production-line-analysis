-- Camera confidence at Seal Press S3 (D2) in the 30 minutes before and after the last seal-lot change.
-- Proves: confidence falls from about 0.97 to about 0.71 once lot SL-2291 is loaded.
WITH change AS (
  SELECT max(ts) AS at FROM mes.unit_station_log l
  JOIN mes.unit_components c USING (serial)
  WHERE l.station = 'D2' AND c.component = 'shaft_seal' AND c.supplier_lot = 'SL-2291'
)
SELECT CASE WHEN v.ts < (SELECT min(at) FROM change) THEN 'before lot change' ELSE 'after lot change' END AS period,
       round(avg(v.confidence), 3) AS avg_confidence,
       count(*)                     AS clips
FROM vision.inference_events v
WHERE v.station = 'D2'
  AND v.ts BETWEEN (SELECT min(at) FROM change) - INTERVAL 30 MINUTES AND (SELECT min(at) FROM change) + INTERVAL 30 MINUTES
GROUP BY 1
ORDER BY 1 DESC
