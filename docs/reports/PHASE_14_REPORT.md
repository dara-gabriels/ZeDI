# Phase 14 — Observability & Reliability

## Summary

Implemented comprehensive observability infrastructure for ZeDI Pay including:
1. **Health Checks & Probes** — Liveness, readiness, database, Redis, memory checks
2. **Structured Logging** — HTTP request logging with correlation IDs
3. **Metrics Collection** — Prometheus-compatible metrics endpoint
4. **Operational Runbooks** — Incident response procedures for common scenarios

## Health Checks

### Endpoints

| Endpoint | Purpose | Checks |
|----------|---------|--------|
| `GET /v1/health` | Comprehensive health | Database, Redis, Memory |
| `GET /v1/health/ready` | Readiness probe | DB + Redis connectivity |
| `GET /v1/health/live` | Liveness probe | App is running |

### Implementation

Updated `HealthController` (`apps/api/src/health/health.controller.ts`):
- Prisma database connectivity check (`SELECT 1`)
- Redis ping check
- Memory heap usage check (150MB threshold)
- Terminus integration for Kubernetes-style probes

**Usage:**
```bash
curl https://api.zedi.pay/v1/health
curl https://api.zedi.pay/v1/health/ready
curl https://api.zedi.pay/v1/health/live
```

## Logging Infrastructure

### HTTP Logging Interceptor

`LoggingInterceptor` (`apps/api/src/telemetry/logging.interceptor.ts`):
- Logs every HTTP request/response
- Structured JSON format
- Includes: method, path, userId, duration, status, requestId, timestamp
- Separate handling for success vs error responses

**Example log output:**
```json
{
  "type": "request_start",
  "method": "POST",
  "path": "/v1/auth/login",
  "userId": "user_123",
  "requestId": "abc123",
  "timestamp": "2024-01-15T10:30:00Z"
}
```

### Request Correlation

All logs include `requestId` for distributed tracing:
- Generated from Fastify request ID or fallback to random
- Carried through all log entries for a single request
- Enables request flow reconstruction

## Metrics Collection

### Telemetry Module

`TelemetryModule` (`apps/api/src/telemetry/telemetry.module.ts`):
- In-memory metrics store (production: export to Prometheus/Datadog)
- Supports counters, gauges, histograms
- Prometheus-compatible export format
- Label-based dimensional metrics

### Metrics Types

| Type | Use Case | Example |
|------|----------|---------|
| Counter | Request counts, errors | `http_requests_total{method, route, status}` |
| Gauge | Current values | `active_connections`, `memory_usage` |
| Histogram | Duration distributions | `http_request_duration_seconds{method, route}` |

### Metrics Interceptor

`MetricsInterceptor` (`apps/api/src/telemetry/metrics.interceptor.ts`):
- Auto-records all HTTP requests
- Request count by method/route/status
- Response time histograms
- Error rate tracking
- Route pattern normalization (UUIDs → `:uuid`, IDs → `:id`)

### Metrics Endpoints

| Endpoint | Format | Purpose |
|----------|--------|---------|
| `GET /v1/metrics` | Prometheus | Scraping by Prometheus |
| `GET /v1/metrics/json` | JSON | Debugging/development |

**Example Prometheus output:**
```
# HELP http_requests_total Total count
# TYPE http_requests_total counter
http_requests_total{method="GET",route="/v1/wallet",status="200"} 150
http_requests_total{method="POST",route="/v1/auth/login",status="200"} 45

# HELP http_request_duration_seconds Histogram of values
# TYPE http_request_duration_seconds histogram
http_request_duration_seconds_bucket{method="GET",route="/v1/wallet",le="0.1"} 120
...
```

## Operational Runbooks

Created in `docs/runbooks/`:

### 001-database-outage.md
- Detection via health checks
- Scope verification procedures
- Immediate mitigation steps
- Communication templates
- Escalation matrix

### 002-redis-outage.md
- Impact assessment (sessions, queues, caching)
- Memory pressure resolution
- Pod restart procedures
- Failover for HA setup

### 003-high-error-rate.md
- Error categorization by endpoint
- Common scenario identification
- Circuit breaker activation
- Traffic management (rate limiting, scaling)

## Alerting Configuration

**Recommended Alerts** (for PagerDuty/Opsgenie integration):

```yaml
alerts:
  - name: database_down
    condition: health:database{status="down"} == 1
    severity: critical
    page: true
    
  - name: redis_down
    condition: health:redis{status="down"} == 1
    severity: critical
    page: true
    
  - name: error_rate_high
    condition: rate(http_requests_errors_total[5m]) > 0.05
    severity: warning
    page: false
    
  - name: latency_p99_high
    condition: histogram_quantile(0.99, http_request_duration_seconds) > 2
    severity: warning
    page: false
```

## Files Created

### New Files
- `apps/api/src/telemetry/telemetry.module.ts` — Metrics collection
- `apps/api/src/telemetry/metrics.controller.ts` — Metrics endpoints
- `apps/api/src/telemetry/logging.interceptor.ts` — HTTP logging
- `apps/api/src/telemetry/metrics.interceptor.ts` — Auto-metrics collection
- `docs/runbooks/001-database-outage.md` — DB outage procedures
- `docs/runbooks/002-redis-outage.md` — Redis outage procedures
- `docs/runbooks/003-high-error-rate.md` — Error spike response

### Modified Files
- `apps/api/src/health/health.controller.ts` — Expanded health checks

## Environment Variables

```bash
# Telemetry
TELEMETRY_ENABLED=true              # Enable/disable metrics collection

# Alerting (Phase 14+)
PAGERDUTY_API_KEY=                   # For paging
OPSGENIE_API_KEY=                    # Alternative paging
SENTRY_DSN=                          # Error tracking
```

## Testing Observability

```bash
# Health checks
curl http://localhost:3001/v1/health
curl http://localhost:3001/v1/health/ready

# Metrics
curl http://localhost:3001/v1/metrics
curl http://localhost:3001/v1/metrics/json

# Trigger error and verify logging
curl -X POST http://localhost:3001/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"invalid": "payload"}'
```

## Production Integration

### Prometheus Setup

```yaml
# prometheus.yml
scrape_configs:
  - job_name: 'zedi-api'
    static_configs:
      - targets: ['api:3001']
    metrics_path: '/v1/metrics'
    scrape_interval: 15s
```

### Kubernetes Probes

```yaml
# deployment.yaml
livenessProbe:
  httpGet:
    path: /v1/health/live
    port: 3001
  initialDelaySeconds: 30
  periodSeconds: 10

readinessProbe:
  httpGet:
    path: /v1/health/ready
    port: 3001
  initialDelaySeconds: 5
  periodSeconds: 5
```

## Pending/Phase 15

The following require external infrastructure and will be addressed in Phase 15:
- **Chaos Engineering** — Network latency injection, pod kills (Litmus/Gremlin)
- **Load Testing** — k6/Artillery scripts for capacity validation
- **DR Drills** — Regional failover testing with Terraform
- **SLO Dashboards** — Grafana dashboards for error budgets

## Next Steps

Phase 15: Hardening — External pentest, compliance audit, bug bash, release gate.
