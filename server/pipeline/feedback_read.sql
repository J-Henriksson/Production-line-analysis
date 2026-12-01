-- Pipeline step: Databricks AI reads every customer mail once, as it arrives.
--   ai_gen       puts the mail in English, whatever language it came in
--   ai_classify  picks the step of the line the complaint points at, from the plant's own process steps
-- A mail that opened a support case goes under that case's number, with the case's serial and
-- warranty cost. The Customers page reads the result (server/queries/feedback_to_line.sql), so it
-- opens at once. Run after customer_mails.sql; feedback_steps.sql follows.
CREATE OR REPLACE TABLE silver.customer_feedback_read AS
WITH arrived AS (
  SELECT coalesce(m.case_id, m.mail_id) AS id, CASE WHEN m.case_id IS NULL THEN 'mail' ELSE 'support case' END AS source,
         coalesce(c.opened_at, m.received_at) AS received_at, m.channel, m.customer, m.sender, m.language, m.subject, m.body AS text,
         coalesce(c.serial, m.serial) AS serial, coalesce(c.warranty_cost_sek, m.warranty_cost_sek) AS warranty_cost_sek
  FROM crm.customer_mails m
  LEFT JOIN crm.support_cases c ON c.case_id = m.case_id
  UNION ALL
  -- a support case with no mail on file: the support desk's own note
  SELECT c.case_id, 'support case', c.opened_at, CAST(NULL AS STRING), CAST(NULL AS STRING), CAST(NULL AS STRING),
         c.language, CAST(NULL AS STRING), c.description, c.serial, c.warranty_cost_sek
  FROM crm.support_cases c
  LEFT ANTI JOIN crm.customer_mails m ON m.case_id = c.case_id
),
texts AS (
  SELECT text, any_value(language) AS language FROM arrived GROUP BY text
),
read AS (
  SELECT text,
         CASE WHEN language = 'en' THEN text
              ELSE ai_gen(concat('Translate this customer mail about an industrial pump into English. Keep the paragraphs and line breaks as they are, ',
                                 'and leave names of people and companies as written. Reply with the translation only. Mail: ', text))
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
