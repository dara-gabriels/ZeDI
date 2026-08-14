# NDPR (Nigeria Data Protection Regulation) Compliance Checklist

## Regulation Reference: NDPR 2019 (NITDA)

## 1. Legal Basis & Consent

- [ ] **Consent Framework**
  - [ ] Explicit consent obtained at signup
  - [ ] Granular consent (separate from ToS)
  - [ ] Consent withdrawal mechanism
  - [ ] Consent records maintained
  - [ ] Parental consent for <16 years

- [ ] **Legal Basis Mapping**
  - [ ] Consent: Marketing, analytics
  - [ ] Contract: Core banking services
  - [ ] Legal obligation: KYC/AML
  - [ ] Vital interests: Fraud prevention
  - [ ] Legitimate interests: Security

## 2. Data Subject Rights

- [ ] **Right to Access**
  - [ ] Self-service data export (PDF/JSON)
  - [ ] Complete data inventory available
  - [ ] 30-day response SLA

- [ ] **Right to Rectification**
  - [ ] Profile editing enabled
  - [ ] Identity verification for changes
  - [ ] Audit trail of changes

- [ ] **Right to Erasure (Right to be Forgotten)**
  - [ ] Account deletion flow
  - [ ] Data retention exceptions (legal)
  - [ ] Anonymization for analytics

- [ ] **Right to Restrict Processing**
  - [ ] Pause processing option
  - [ ] Exception handling (legal reqs)

- [ ] **Right to Data Portability**
  - [ ] Standard format export (JSON/CSV)
  - [ ] Machine-readable format
  - [ ] Direct transfer to third party

- [ ] **Right to Object**
  - [ ] Marketing opt-out
  - [ ] Profiling opt-out
  - [ ] Automated decision explanation

## 3. Data Protection Principles

- [ ] **Lawful, Fair, Transparent**
  - [ ] Privacy Policy (plain English)
  - [ ] Data usage explanations
  - [ ] Third-party sharing disclosed

- [ ] **Purpose Limitation**
  - [ ] Data collected for specific purposes
  - [ ] No repurposing without consent
  - [ ] Purpose documentation

- [ ] **Data Minimization**
  - [ ] Only necessary data collected
  - [ ] Tiered KYC (minimal for Level 0)
  - [ ] Regular data review

- [ ] **Accuracy**
  - [ ] Data validation at entry
  - [ ] Update mechanisms
  - [ ] Regular accuracy checks

- [ ] **Storage Limitation**
  - [ ] Retention schedule documented
  - [ ] Automatic deletion post-retention
  - [ ] Legal hold capabilities

- [ ] **Integrity & Confidentiality**
  - [ ] Encryption at rest (AES-256)
  - [ ] Encryption in transit (TLS 1.3)
  - [ ] Access controls
  - [ ] Regular security testing

## 4. Security Measures

- [ ] **Technical Measures**
  - [ ] Pseudonymization where possible
  - [ ] Data masking in non-prod
  - [ ] API authentication (OAuth 2.0)
  - [ ] Database encryption
  - [ ] Key management (HSM/KMS)

- [ ] **Organizational Measures**
  - [ ] DPO appointed
  - [ ] Staff training program
  - [ ] Confidentiality agreements
  - [ ] Access logs reviewed

## 5. Data Breach Response

- [ ] **Detection & Assessment**
  - [ ] Breach detection systems
  - [ ] Severity assessment matrix
  - [ ] Documentation procedures

- [ ] **Notification Requirements**
  - [ ] NITDA notification (≤72 hours)
  - [ ] Data subject notification (without undue delay)
  - [ ] Communication templates
  - [ ] Breach register maintained

- [ ] **Remediation**
  - [ ] Containment procedures
  - [ ] Recovery procedures
  - [ ] Post-breach review

## 6. Cross-Border Transfers

- [ ] **Transfer Mechanisms**
  - [ ] Adequacy decisions (none for Nigeria)
  - [ ] Standard contractual clauses
  - [ ] Binding corporate rules
  - [ ] Cloud provider agreements

- [ ] **Current Transfers**
  - [ ] AWS/Google Cloud locations verified
  - [ ] Data localization compliance
  - [ ] Transfer impact assessments

## 7. Documentation Requirements

- [ ] **Privacy Policy**
  - [ ] Controller identity
  - [ ] DPO contact
  - [ ] Purpose of processing
  - [ ] Legal basis
  - [ ] Recipients/categories
  - [ ] Retention periods
  - [ ] Rights explanation
  - [ ] Complaint mechanism

- [ ] **Records of Processing**
  - [ ] Processing activities register
  - [ ] Data flow mapping
  - [ ] Third-party processors list
  - [ ] DPIA (Data Protection Impact Assessment)

- [ ] **Contracts**
  - [ ] Processor agreements (GDPR-style clauses)
  - [ ] Data sharing agreements
  - [ ] Sub-processor oversight

## 8. Data Protection Officer

- [ ] **DPO Requirements**
  - [ ] Independent role
  - [ ] Expert knowledge
  - [ ] Contact details published
  - [ ] NITDA notification

- [ ] **DPO Responsibilities**
  - [ ] Monitor compliance
  - [ ] Train staff
  - [ ] Handle complaints
  - [ ] Liaise with NITDA

## 9. Compliance Monitoring

- [ ] **Regular Audits**
  - [ ] Quarterly self-assessment
  - [ ] Annual external audit
  - [ ] Penetration testing
  - [ ] Policy reviews (annual)

- [ ] **Training**
  - [ ] Staff NDPR awareness
  - [ ] Developer secure coding
  - [ ] Incident response training

## 10. Pre-Launch Verification

### Privacy by Design Review

- [ ] Data collection minimized
- [ ] Default privacy settings (high)
- [ ] Privacy Policy reviewed by legal
- [ ] Cookie consent implemented (if applicable)
- [ ] Analytics anonymized

### Technical Review

- [ ] Encryption verified
- [ ] Access controls tested
- [ ] Audit logs enabled
- [ ] Backup encryption verified
- [ ] Deletion procedures tested

## Sign-Off

| Role | Name | Signature | Date |
|------|------|-----------|------|
| DPO | | | |
| CTO | | | |
| Legal Counsel | | | |

## References

- NDPR 2019: https://nitda.gov.ng/ndpr/
- Implementation Framework: [Link]
- NITDA Guidelines: [Link]

---
**Last Updated**: 2024-01-15
**Next Review**: 2024-04-15
