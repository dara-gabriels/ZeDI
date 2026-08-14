# Runbook: Database Outage

## Summary

This runbook covers response procedures for PostgreSQL database unavailability.

## Detection

**Alerts:**
- `database_down` — Health check failing
- `high_database_connection_errors` — Connection pool exhaustion
- `database_replication_lag` — Replica lag > 30 seconds

## Impact

- User login/signup will fail
- Transaction processing stops
- Wallet reads fail (reads may use cache briefly)

## Response Procedures

### 1. Verify the Outage

```bash
# Check health endpoint
curl https://api.zedi.pay/v1/health

# Check database connectivity from app pod
kubectl exec -it <api-pod> -- npx prisma db execute --stdin <<<'SELECT 1'
```

### 2. Check Database Status

```bash
# View PostgreSQL logs
kubectl logs -l app=postgres --tail=100

# Check connection count
kubectl exec -it postgres-0 -- psql -c "SELECT count(*) FROM pg_stat_activity;"
```

### 3. Immediate Mitigation

**If connection pool exhaustion:**
```bash
# Restart API pods to reset connections
kubectl rollout restart deployment/api
```

**If primary database is down:**
1. Verify replica status
2. Consider promoting replica (requires human approval per §21)

### 4. Communication

| Channel | Message |
|---------|---------|
| Status page | "ZeDI Pay is experiencing technical difficulties. We're investigating." |
| Internal Slack | `@channel Database outage detected - <name> is incident lead` |
| Customer comms | Use status page updates only until resolved |

## Recovery Verification

```bash
# Verify health checks passing
curl https://api.zedi.pay/v1/health/ready

# Check critical flows
curl -X POST https://api.zedi.pay/v1/auth/phone/otp/send \
  -H "Content-Type: application/json" \
  -d '{"phone": "+2348012345678"}'
```

## Post-Incident

1. Document timeline in incident channel
2. Create post-mortem within 48 hours
3. Update this runbook with lessons learned

## Escalation

- > 5 minutes: Page engineering lead
- > 15 minutes: Page CTO
- > 30 minutes: Activate war room

## Related

- [Database Failover Procedure](002-database-failover.md)
- [Connection Pool Tuning](003-connection-pool.md)
