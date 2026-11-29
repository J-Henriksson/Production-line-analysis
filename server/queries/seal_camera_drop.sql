-- Camera confidence at Seal Press S3 (D2): the hour before seal lot SL-2291 arrived, against the
-- first hour the lot ran on the press.
-- Proves: confidence falls from about 0.97 to about 0.72 once lot SL-2291 is loaded.
WITH lot AS (
  SELECT (SELECT received_at FROM erp.supplier_lots WHERE lot = 'SL-2291' AND component = 'shaft_seal') AS received,
         (SELECT min(l.ts) FROM mes.unit_station_log l
          JOIN mes.unit_components c USING (serial)
          WHERE l.station_id = 'D2' AND c.component = 'shaft_seal' AND c.supplier_lot = 'SL-2291') AS loaded
)
SELECT CASE WHEN v.ts < lot.received THEN 'hour before the lot arrived' ELSE 'first hour on the press' END AS period,
       round(avg(v.confidence), 3) AS avg_confidence,
       count(*)                     AS clips
FROM vision.inference_events v
CROSS JOIN lot
WHERE v.station_id = 'D2'
  AND ((v.ts >= lot.received - INTERVAL 60 MINUTES AND v.ts < lot.received)
    OR (v.ts >= lot.loaded AND v.ts < lot.loaded + INTERVAL 60 MINUTES))
GROUP BY 1
ORDER BY 1 DESC
