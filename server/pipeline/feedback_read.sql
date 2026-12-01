-- Pipeline step: Databricks AI reads every support case and customer mail once, as it arrives.
--   ai_gen       puts the text in English, whatever language it came in
--   ai_classify  picks the step of the line the complaint points at, from the plant's own process steps
-- The Customers page reads the result (server/queries/feedback_to_line.sql), so it opens at once.
-- Run after customer_mails.sql; feedback_steps.sql follows.
CREATE OR REPLACE TABLE silver.customer_feedback_read AS
WITH arrived AS (
  SELECT case_id AS id, 'support case' AS source, opened_at AS received_at, CAST(NULL AS STRING) AS channel, CAST(NULL AS STRING) AS customer,
         language, CAST(NULL AS STRING) AS subject, description AS text, serial, warranty_cost_sek
  FROM crm.support_cases
  UNION ALL
  SELECT mail_id, 'mail', received_at, channel, customer, language, subject, body, serial, warranty_cost_sek
  FROM crm.customer_mails
),
texts AS (
  SELECT text, any_value(language) AS language FROM arrived GROUP BY text
),
read AS (
  SELECT text,
         CASE WHEN language = 'en' THEN text
              ELSE ai_gen(concat('Translate this customer message about an industrial pump into English. Reply with the translation only. Message: ', text))
         END AS english,
         ai_classify(text, ARRAY(
           'shaft seal pressing', 'bearing pressing', 'impeller mounting', 'motor coupling and shaft alignment',
           'fastener torque', 'rotor balancing', 'housing machining', 'powder coating', 'stator winding',
           'controller and electrical test', 'labelling and documentation', 'packing and transport')) AS process_step
  FROM texts
)
SELECT a.*, r.english, r.process_step, current_timestamp() AS read_at
FROM arrived a
JOIN read r ON r.text = a.text
