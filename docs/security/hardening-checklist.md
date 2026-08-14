# Security Hardening Checklist

## Pre-Production Security Review

### Authentication & Authorization

- [ ] **JWT Security**
  - [ ] RS256 algorithm enforced (not HS256)
  - [ ] Short access token expiry (≤15 minutes)
  - [ ] Refresh token rotation implemented
  - [ ] Token replay detection active
  - [ ] Secure key storage (AWS KMS/Vault)

- [ ] **PIN Security**
  - [ ] Argon2id hashing (not bcrypt)
  - [ ] Rate limiting on PIN attempts (5 tries → lockout)
  - [ ] Progressive lockout delays
  - [ ] No PIN storage in logs

- [ ] **Session Management**
  - [ ] Device binding verified
  - [ ] Concurrent session limits (max 5 per user)
  - [ ] Session revocation working
  - [ ] Idle timeout (30 minutes)

### Data Protection

- [ ] **Encryption at Rest**
  - [ ] Database encrypted (AWS RDS/TDE)
  - [ ] Backup encryption verified
  - [ ] Key rotation schedule (90 days)

- [ ] **Encryption in Transit**
  - [ ] TLS 1.3 enforced
  - [ ] HSTS headers configured
  - [ ] Certificate expiry monitoring
  - [ ] No HTTP fallback

- [ ] **Sensitive Data**
  - [ ] PII encrypted in database
  - [ ] BVN/NIN encrypted with separate keys
  - [ ] No sensitive data in logs
  - [ ] Memory sanitization on logout

### API Security

- [ ] **Input Validation**
  - [ ] Strict DTO validation on all endpoints
  - [ ] SQL injection prevention (Prisma parameterized)
  - [ ] XSS prevention (output encoding)
  - [ ] File upload restrictions (if applicable)

- [ ] **Rate Limiting**
  - [ ] Global rate limit: 100 req/min per IP
  - [ ] Auth endpoints: 10 req/min
  - [ ] Sensitive ops: 5 req/min
  - [ ] Burst handling configured

- [ ] **CORS Configuration**
  - [ ] Whitelist-only origins
  - [ ] No wildcard in production
  - [ ] Credentials header secured

### Infrastructure Security

- [ ] **Container Security**
  - [ ] Non-root user in containers
  - [ ] Read-only root filesystem
  - [ ] Resource limits (CPU/memory)
  - [ ] Image scanning (Trivy/Snyk)
  - [ ] No secrets in images

- [ ] **Network Security**
  - [ ] VPC isolation
  - [ ] Security groups minimal
  - [ ] Database not publicly accessible
  - [ ] Redis not publicly accessible
  - [ ] API Gateway/WAF configured

- [ ] **Secrets Management**
  - [ ] No hardcoded secrets
  - [ ] Environment variables validated
  - [ ] Secrets rotation automated
  - [ ] Audit logging for secret access

### Financial Security

- [ ] **Transaction Integrity**
  - [ ] Idempotency keys enforced
  - [ ] Double-entry ledger verified
  - [ ] Reconciliation job running
  - [ ] Webhook signature verification

- [ ] **Fraud Prevention**
  - [ ] Velocity checks on transfers
  - [ ] Unusual pattern detection
  - [ ] Large transaction alerts (≥₦100k)
  - [ ] Sanctions list screening

- [ ] **KYC Compliance**
  - [ ] Identity verification at Level 2/3
  - [ ] Document retention policy
  - [ ] PEP screening implemented
  - [ ] Suspicious activity reporting

### Monitoring & Alerting

- [ ] **Security Monitoring**
  - [ ] Failed auth attempt alerts
  - [ ] Privilege escalation detection
  - [ ] Data exfiltration patterns
  - [ ] Anomalous API behavior

- [ ] **Audit Logging**
  - [ ] All financial transactions logged
  - [ ] Admin actions logged
  - [ ] Log tamper protection
  - [ ] Retention: 7 years (regulatory)

## Security Testing

- [ ] **Automated Scanning**
  - [ ] SAST (SonarQube/Semgrep) passing
  - [ ] Dependency scan (Snyk/npm audit) passing
  - [ ] Container scan passing
  - [ ] Secret scan (truffleHog/gitleaks) passing

- [ ] **Manual Testing**
  - [ ] OWASP Top 10 review
  - [ ] Business logic flaws
  - [ ] Session management testing
  - [ ] Payment flow security review

- [ ] **External Pentest**
  - [ ] Vendor engaged (Cure53/Trail of Bits)
  - [ ] Scope defined (API + Web + Mobile)
  - [ ] Timeline: 2 weeks
  - [ ] Remediation buffer: 2 weeks

## Sign-Off

| Role | Name | Signature | Date |
|------|------|-----------|------|
| Security Lead | | | |
| CTO | | | |
| Compliance Officer | | | |

## Notes

- All items must be checked before production
- Exceptions require documented risk acceptance
- Last updated: 2024-01-15
