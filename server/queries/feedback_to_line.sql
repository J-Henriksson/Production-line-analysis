-- The Customers page: every customer mail, already read by Databricks AI
-- (server/pipeline/feedback_read.sql puts each in English and picks the step of the line it points at;
-- feedback_steps.sql says in one sentence what the customers pointing at a step report).
-- Here it is joined to the pump the customer writes about: its product and the day it shipped, and
-- through the genealogy the seal lot built into it and that lot's supplier.
SELECT f.id AS case_id, f.source, f.received_at AS opened_at, f.channel, f.customer, f.sender, f.language, f.subject,
       f.text AS description, f.english, f.process_step, s.customers_say,
       f.warranty_cost_sek, f.serial, p.product, d.shipped_at, u.supplier_lot AS seal_lot, l.supplier_id AS seal_supplier, f.read_at
FROM silver.customer_feedback_read f
LEFT JOIN silver.customer_feedback_steps s ON s.process_step = f.process_step
LEFT JOIN mes.units p ON p.serial = f.serial
LEFT JOIN erp.units_shipped d ON d.serial = f.serial
LEFT JOIN mes.unit_components u ON u.serial = f.serial AND u.component = 'shaft_seal'
LEFT JOIN erp.supplier_lots   l ON l.lot = u.supplier_lot AND l.component = 'shaft_seal'
ORDER BY f.received_at DESC
LIMIT 200
