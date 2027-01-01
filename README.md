# HireGridX Database

This directory centralizes HireGridX's PostgreSQL / Neon Serverless database migrations, schema documentation, shared pool configuration, SQL verification queries, and backup utilities.

## Structure

- `migrations/` — Tracked SQL migration & rollback files (`migration_v8_platform_control.sql`, `migration_v9_platform_control.sql`, `rollback_v8_platform_control.sql`, `rollback_v9_platform_control.sql`). Executed automatically on backend boot by `backend/src/database/init.js`.
- `schemas/` — Schema documentation covering `v1`–`v7` DDL managed in `backend/src/database/init.js` and `v8+` SQL migrations.
- `config/` — Shared pure-JS database pool and Neon `-pooler` configuration (`database.config.js`), consumed by `backend/src/config/database.js`.
- `sql/` — SQL verification scripts (`verify_counts.sql`, `verify_platform_migration.sql`).
- `scripts/` — Database backup script (`backup.sh`). Note: Node.js diagnostic scripts that depend on `backend/node_modules` (`pg`, `dotenv`) remain under `backend/scripts/`.

## Common Commands

```bash
# Verify table row counts
psql "$DATABASE_URL" -f database/sql/verify_counts.sql

# Verify platform migration columns, constraints, and indexes
psql "$DATABASE_URL" -f database/sql/verify_platform_migration.sql

# Create a compressed pg_dump backup
./database/scripts/backup.sh "$DATABASE_URL"
```
