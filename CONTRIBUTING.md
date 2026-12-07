# Contributing & Git Collaboration Policy (Assessment 10)

1. **Branching Strategy**: Create short-lived feature branches from `main` using `feat/<scope>`, `fix/<scope>`, or `incident/<id>-<summary>`. Direct pushes to `main` are disallowed via branch protection.
2. **Pull Request Reviews**: Every PR requires at least 1 approving review from the relevant `CODEOWNERS` group and passing CI status checks.
3. **Database Migrations**: Any SQL file in `apps/api/src/db/migrations/` must be idempotent (`IF NOT EXISTS`), indexed for measured query patterns, and reviewed by `@clientsphere-db-reviewers`.
4. **Test Gates**: PRs cannot merge unless Node API integration tests, Python pytest suites, frontend unit tests, and typechecks pass.
5. **Commit Messages**: Use Conventional Commits (`feat(api): ...`, `fix(incidents): ...`, `docs(openapi): ...`).
