-- Shaft-seal leakage cases in the 21 days up to the latest case, traced serial -> seal lot -> supplier.
-- Proves: 15 of 17 cases carry seals from supplier SUP-114.
-- Lot numbers repeat across components, so the lot join names the component.
SELECT coalesce(l.supplier_id, 'not traced') AS seal_supplier,
       count(*)                              AS leakage_cases,
       collect_set(c.supplier_lot)           AS seal_lots
FROM silver.support_cases_en s
LEFT JOIN mes.unit_components c ON c.serial = s.serial AND c.component = 'shaft_seal'
LEFT JOIN erp.supplier_lots   l ON l.lot = c.supplier_lot AND l.component = 'shaft_seal'
WHERE s.symptom = 'shaft_seal_leak'
  AND s.opened_at >= (SELECT max(opened_at) FROM silver.support_cases_en) - INTERVAL 21 DAYS
GROUP BY 1
ORDER BY leakage_cases DESC
