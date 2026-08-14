# Runbook: High Error Rate

## Summary

Response to elevated 4xx/5xx error rates in the API.

## Detection

**Alerts:**
- `error_rate_high` — > 5% errors over 5 minutes
- `5xx_rate_high` — > 1% 5xx errors
- `latency_p99_high` — P99 latency > 2s

## Response Procedures

### 1. Identify Scope

```bash
# Check error distribution by endpoint
kubectl logs -l app=api --tail=1000 | jq -r '.path' | sort | uniq -c | sort -rn | head -20

# Check error types
kubectl logs -l app=api --tail=1000 | jq -r '.error' | sort | uniq -c | sort -rn | head -10
```

### 2. Common Scenarios

**Database Connection Errors:**
- See [Database Outage](001-database-outage.md)

**Redis Connection Errors:**
- See [Redis Outage](002-redis-outage.md)

**Rate Limiting Triggered:**
```bash
# Check rate limit metrics
curl https://api.zedi.pay/v1/metrics | grep rate_limit
```

**Third-Party Provider Down:**
- Check Paystack status: https://status.paystack.com
- Check Flutterwave status: https://status.flutterwave.com

### 3. Circuit Breaker Activation

If external provider is failing:
```bash
# Enable circuit breaker via env
kubectl set env deployment/api PAYSTACK_CIRCUIT_BREAKER=true

# Verify
kubectl rollout status deployment/api
```

### 4. Traffic Management

**If under attack/high load:**
```bash
# Enable stricter rate limiting
kubectl set env deployment/api RATE_LIMIT_RPS=10

# Scale up pods
kubectl scale deployment api --replicas=10
```

## Communication

| Time | Action |
|------|--------|
| 0 min | Acknowledge alert, start investigation |
| 5 min | Post to #incidents channel with initial findings |
| 15 min | If unresolved, update status page |
| 30 min | War room if needed |

## Post-Incident

- Identify root cause category:
  - Code bug → Create P1 ticket
  - Infrastructure → Review capacity planning
  - Third-party → Review SLAs and fallbacks

## Prevention

- Comprehensive error handling
- Circuit breakers on external calls
- Load testing before major releases
- Feature flags for quick rollbacks
