-- Logs y metricas para API Gateway (ejecutar en Supabase SQL Editor)

CREATE TABLE IF NOT EXISTS api_gateway_logs (
  id BIGSERIAL PRIMARY KEY,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  endpoint TEXT NOT NULL,
  method VARCHAR(16) NOT NULL,
  user_email TEXT,
  ip VARCHAR(64),
  status_code INT NOT NULL,
  response_ms NUMERIC(10,2) NOT NULL
);

CREATE TABLE IF NOT EXISTS api_gateway_metrics (
  id BIGSERIAL PRIMARY KEY,
  endpoint TEXT NOT NULL UNIQUE,
  requests INT NOT NULL DEFAULT 0,
  total_ms NUMERIC(14,2) NOT NULL DEFAULT 0,
  avg_response_ms NUMERIC(10,2) NOT NULL DEFAULT 0,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS api_gateway_errors (
  id BIGSERIAL PRIMARY KEY,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  service TEXT NOT NULL,
  endpoint TEXT NOT NULL,
  method VARCHAR(16) NOT NULL,
  user_email TEXT,
  ip VARCHAR(64),
  status_code INT NOT NULL,
  error_message TEXT NOT NULL,
  stack_trace TEXT
);
