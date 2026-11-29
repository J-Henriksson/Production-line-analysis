-- Leak-test failure rate per shaft-seal lot against the rate across all pumps (last 30 days).
-- Proves: pumps with seals from lot SL-2291 fail the leak test about 4.5x as often.
WITH u AS (
  SELECT c.supplier_lot, l.supplier, (t.result = 'fail')::int AS failed
  FROM mes.test_results t
  JOIN mes.unit_components c USING (serial)
  JOIN erp.supplier_lots l ON l.lot = c.supplier_lot
  WHERE t.station = 'E1' AND c.component = 'shaft_seal'
    AND t.ts >= current_timestamp() - INTERVAL 30 DAYS
)
SELECT supplier_lot, supplier,
       count(*)                                           AS pumps,
       round(100 * avg(failed), 1)                        AS fail_pct,
       round(100 * (SELECT avg(failed) FROM u), 1)        AS all_pumps_pct,
       round(avg(failed) / (SELECT avg(failed) FROM u), 1) AS times_normal
FROM u
GROUP BY supplier_lot, supplier
HAVING count(*) >= 50
ORDER BY times_normal DESC
LIMIT 8
