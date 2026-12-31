# Database Schemas

Core PostgreSQL relational schemas (`v1` through `v7`) are initialized and versioned transactionally by [`backend/src/database/init.js`](../../backend/src/database/init.js), tracked in the `schema_migrations` table.

Subsequent incremental SQL migrations (`v8` and later) live in [`../migrations/`](../migrations/) and are automatically applied in filename order by `initDb()`.

## Schema Versions Summary
- **v1**: Core tables (`schema_migrations`, `branches`, `companies`, `hierarchy_nodes`, `modules`, `questions`, `users`, `plans`, `plan_mappings`, `purchases`, `payment_requests`, `access_requests`, `device_requests`, `admin_users`, `content_managers`, `otps`, `feedbacks`, `exam_attempts`, `first_attempts`, `security_logs`, `settings`)
- **v2**: Placement Mission (`placement_mission_cycles`, `placement_mission_attempts`, `leaderboard_snapshots`, `leaderboard_job_runs`)
- **v3**: Draft / Publish status columns (`publication_status`, `is_active`)
- **v4**: Performance indexes
- **v5**: Scale-up columns & indexes (`token_version`, `login_otps`, `news`, etc.)
- **v6**: Branch-Based Access System (`company_branch_mappings`, `content_branch_mappings`, `general` branch seed)
- **v7**: Module Revision / Spaced Repetition (`revision_modules`, `user_revision_schedules`, `user_revision_attempts`, `notifications`, `revision_sessions`)
- **v8 / v9**: Tracked SQL files in `database/migrations/` (`platform` control across 8 content tables)
