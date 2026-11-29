CREATE TABLE IF NOT EXISTS app.approvals (
  incident    STRING,
  action      STRING,
  owner       STRING,
  approved_by STRING,
  approved_at TIMESTAMP
)
