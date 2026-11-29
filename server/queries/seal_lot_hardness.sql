-- Incoming hardness of the last 13 shaft-seal lots, against the 70 +/- 3 Shore A tolerance.
-- Proves: SL-2291 measured 68 Shore A, inside tolerance but at its lower edge.
SELECT lot, supplier_id AS supplier, date(received_at) AS received, measured_value AS shore_a,
       CASE WHEN measured_value < 69 THEN 'low edge' ELSE 'normal' END AS note
FROM erp.supplier_lots
WHERE component = 'shaft_seal'
ORDER BY received_at DESC
LIMIT 13
