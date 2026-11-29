-- Defect rate per station over the last 30 days, from what each station's inspection found.
-- Feeds the inspection plan: "Use defect rates from Databricks".
SELECT station_id,
       sum(clips)                                   AS inspected,
       sum(defect_clips)                            AS defects,
       round(1e6 * sum(defect_clips) / sum(clips))  AS defects_per_million
FROM silver.station_quality_1m
WHERE minute_ts >= current_timestamp() - INTERVAL 30 DAYS
GROUP BY station_id
HAVING sum(clips) > 0
