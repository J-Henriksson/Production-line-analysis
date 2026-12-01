-- Pipeline step: for each step of the line, ai_gen says in one sentence what the customers pointing at it report.
-- Run after feedback_read.sql.
CREATE OR REPLACE TABLE silver.customer_feedback_steps AS
SELECT process_step,
       count(*) AS mails,
       ai_gen(concat('In one short plain sentence, say what these customers report about their pump. Do not give advice. Reports: ',
                     concat_ws(' | ', slice(collect_set(english), 1, 12)))) AS customers_say
FROM silver.customer_feedback_read
GROUP BY process_step
