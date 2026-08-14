# Runbook: Redis Outage

## Summary

Redis is used for sessions, queues (BullMQ), and caching. This runbook covers Redis failure scenarios.

## Detection

**Alerts:**
- `redis_down` — Health check failing
- `redis_memory_high` — Memory usage > 90%
- `bullmq_queue_stalled` — Jobs not processing

## Impact

| Service | Impact Level | Notes |
|---------|--------------|-------|
| Sessions | HIGH | Users logged out, can't auth |
| Queues (jobs) | HIGH | Background processing stops |
| Rate limiting | MEDIUM | Falls back to in-memory |
| Caching | LOW | DB queries increase |

## Response Procedures

### 1. Verify Outage

```bash
# Check Redis connectivity
kubectl exec -it <api-pod> -- redis-cli ping

# Check memory usage
kubectl exec -it redis-0 -- redis-cli info memory | grep used_memory_human
```

### 2. Memory Pressure (most common)

```bash
# Check memory usage
kubectl exec -it redis-0 -- redis-cli info memory

# If > 90%, check key distribution
kubectl exec -it redis-0 -- redis-cli --bigkeys

# Emergency: Clear non-critical keys (requires approval)
kubectl exec -it redis-0 -- redis-cli EVAL \
  "return redis.call('del', unpack(redis.call('keys', 'cache:*')))" 0
```

### 3. Pod Restart

```bash
# If Redis pod is stuck
kubectl delete pod redis-0
# StatefulSet will recreate with same data
```

### 4. Failover (HA setup)

If using Redis Sentinel or Cluster:
```bash
# Check sentinel status
kubectl exec -it redis-sentinel-0 -- redis-cli -p 26379 sentinel master mymaster

# Force failover if needed
kubectl exec -it redis-sentinel-0 -- redis-cli -p 26379 sentinel failover mymaster
```

## Recovery Verification

```bash
# Verify connectivity
curl https://api.zedi.pay/v1/health

# Test queue processing
kubectl logs -l app=api --tail=50 | grep -i "bullmq\|job"
```

## Prevention

- Enable Redis persistence (AOF + RDB)
- Set maxmemory-policy to allkeys-lru
- Monitor memory growth trend
- Scale vertically before reaching 80%

## Escalation

- > 10 minutes: Page platform team
- > 30 minutes: Consider degraded mode (disable non-essential features)
