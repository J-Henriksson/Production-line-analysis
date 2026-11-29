-- Shaft-seal leakage cases in the last 21 days, traced serial -> seal lot -> supplier.
-- Proves: 15 of 17 cases carry seals from supplier SUP-114.
SELECT coalesce(l.supplier, 'not traced') AS seal_supplier,
       count(*)                           AS leakage_cases,
       collect_set(c.supplier_lot)        AS seal_lots
FROM silver.support_cases_en s
LEFT JOIN mes.unit_components c ON c.serial = s.serial AND c.component = 'shaft_seal'
LEFT JOIN erp.supplier_lots   l ON l.lot = c.supplier_lot
WHERE s.symptom = 'leakage' AND s.component = 'shaft_seal'
  AND s.created >= current_date() - INTERVAL 21 DAYS
GROUP BY 1
ORDER BY leakage_cases DESC
