## Summary
Describe the assessment feature, bug fix, or incident regression included in this PR.

## Checklist
- [ ] Code adheres to modular boundaries (`apps/web`, `apps/api`, `services/intelligence`)
- [ ] Input validation and server-side RBAC/ownership checks are enforced
- [ ] No secrets, `.env` files, or real customer PII committed
- [ ] Database migrations are backward-compatible and reviewed for transaction/index safety
- [ ] Automated tests added/updated (unit, API integration, pytest, or E2E)
- [ ] Documentation / OpenAPI spec / RCA updated where applicable
