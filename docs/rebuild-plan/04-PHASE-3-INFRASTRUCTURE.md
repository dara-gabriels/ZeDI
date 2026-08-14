# Phase 3 — Infrastructure (Terraform on AWS, CD, Observability)

**Status: not started.** Phase 1 gave you Dockerfiles and CI that builds them; this phase is
where they actually run somewhere real, continuously, with rollback and monitoring.

## Why this phase, why now

Everything up to here is verifiable locally. This phase is the first point where the app is
reachable by anyone other than the people running it on their own machine.

## Tasks

1. **Terraform module layout** (see the sketch in the original evaluation — repeated here for
   convenience):
   ```
   infra/terraform/
     modules/
       network/       # VPC, subnets, NAT, security groups
       database/      # RDS Postgres (Multi-AZ), parameter groups, backup policy
       cache/         # ElastiCache Redis
       ecs-service/   # reusable module: task def, service, ALB target group, autoscaling
       secrets/       # AWS Secrets Manager entries, IAM policies to read them
     environments/
       staging/
       production/
   ```
2. **ECS Fargate over EKS** at this stage — container orchestration and rolling deploys
   without a Kubernetes control plane to operate. Revisit only if you outgrow Fargate's
   constraints, which is unlikely for a while at this team size.
3. **Secrets in AWS Secrets Manager**, injected at ECS task runtime — never baked into images
   or committed anywhere, including Terraform state (use a remote state backend with
   encryption, e.g. S3 + DynamoDB locking, and never `terraform output` a secret to a log).
   Given the PII-encryption key's sensitivity (it protects NIN/BVN), set up **KMS-backed key
   rotation** rather than a static key.
4. **ECR repositories** for the four images — this is what unblocks the commented-out
   `push-images` job in `.github/workflows/ci.yml` from Phase 1.
5. **GitHub OIDC → AWS IAM role** for CI to authenticate without long-lived AWS keys stored as
   GitHub secrets.
6. **CD pipeline**: merge to `main` → build/push (Phase 1, already wired) → deploy to staging
   automatically → manual approval gate → deploy to production. Test rollback explicitly —
   don't assume it works because the forward path does.
7. **Observability**: `sentry.ts` and OTel instrumentation already exist in
   `backend/api/src/telemetry/`. Stand up an OTel collector feeding your APM of choice
   (Grafana Cloud, Honeycomb, or CloudWatch+X-Ray if staying AWS-native), and wire the
   existing runbooks (`docs/runbooks/`) to real alert rules instead of prose describing what
   an alert *should* do.

## Exit criteria

- [ ] Staging environment fully stood up via Terraform, reachable, and running current `main`.
- [ ] A merge to `main` results in an automatic staging deploy with no manual steps.
- [ ] Production deploy requires an explicit approval gate.
- [ ] Rollback has been tested at least once, not just documented.
- [ ] At least one alert (e.g., elevated 5xx rate, or a `PENDING` transaction backlog from the
      Phase 0 reconciliation job) fires against a real APM rule, not just a runbook description.
