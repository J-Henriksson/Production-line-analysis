-- The Customers page: every support case and customer mail, already read by Databricks AI
-- (server/pipeline/feedback_read.sql puts each in English and picks the step of the line it points at;
-- feedback_steps.sql says in one sentence what the customers pointing at a step report).
-- Here it is joined to the genealogy: serial -> the seal lot built into that pump -> its supplier.
SELECT f.id AS case_id, f.source, f.received_at AS opened_at, f.channel, f.customer, f.language, f.subject,
       f.text AS description, f.english, f.process_step, s.customers_say,
       f.warranty_cost_sek, f.serial, u.supplier_lot AS seal_lot, l.supplier_id AS seal_supplier, f.read_at
FROM silver.customer_feedback_read f
LEFT JOIN silver.customer_feedback_steps s ON s.process_step = f.process_step
LEFT JOIN mes.unit_components u ON u.serial = f.serial AND u.component = 'shaft_seal'
LEFT JOIN erp.supplier_lots   l ON l.lot = u.supplier_lot AND l.component = 'shaft_seal'
ORDER BY f.received_at DESC
LIMIT 200
