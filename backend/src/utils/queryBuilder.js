const { getPlatformSqlFilter, WHITELISTED_PLATFORM_TABLES } = require("./platformHelper");
const { ApiError } = require("./ApiError");

// SEC-005: Column allowlist — only allowlisted DB columns may be used in where_* filters and orderBy.
const COLUMN_ALLOWLIST = {
  companies: ["id", "name", "description", "logo_url", "access_type", "is_premium", "price", "sell_type", "display_order", "created_at", "platform", "publication_status"],
  branches: ["id", "name", "code", "description", "status", "is_general", "created_by", "platform", "created_at", "updated_at"],
  hierarchy_nodes: ["id", "name", "type", "parent_id", "description", "access_type", "is_premium", "sell_type", "display_order", "created_at", "platform"],
  modules: ["id", "title", "module_type", "parent_id", "description", "category", "time_limit", "pass_percentage", "marks_per_question", "negative_marks", "total_marks", "access_mode", "access_type", "is_premium", "price", "display_order", "is_master", "branch_id", "created_by", "publication_status", "is_placement_mission", "cycle_id", "platform", "start_time", "end_time"],
  plans: ["id", "name", "price", "duration", "duration_days", "is_active", "is_freemium", "platform", "created_at", "active_from", "active_until"],
  users: ["id", "name", "email", "role", "branch", "semester", "xp", "level", "rank", "specialization", "has_full_premium", "device_id", "max_devices", "active_plan_id", "plan_expiry", "branch_id", "created_at", "updated_at"],
  feedbacks: ["id", "user_id", "user_name", "user_email", "feedback_type", "message", "created_at"],
  access_requests: ["id", "user_id", "status", "created_at"],
  device_requests: ["id", "user_id", "status", "created_at"],
  otps: ["id", "email", "otp", "expires_at", "is_verified", "failed_attempts", "created_at"],
  login_otps: ["id", "user_id", "email", "otp_hash", "purpose", "device_id", "device_name", "attempts", "max_attempts", "expires_at", "used_at", "created_at"],
  notifications: ["id", "user_id", "title", "message", "type", "topic_id", "module_id", "is_read", "created_at"],
  security_logs: ["id", "user_id", "user_name", "user_email", "event_type", "details", "created_at"],
  plan_mappings: ["id", "plan_id", "company_id", "branch_id", "created_at"],
  company_branch_mappings: ["id", "company_id", "branch_id", "assignment_scope", "created_by", "created_at"],
  content_branch_mappings: ["id", "content_id", "content_type", "branch_id", "assignment_scope", "created_by", "created_at"],
  revision_modules: ["id", "branch_id", "subject_id", "topic_id", "title", "source_topic_id", "source_module_ids", "mcq_count", "selection_mode", "is_active", "created_at", "updated_at", "platform"],
  user_revision_schedules: ["id", "user_id", "topic_id", "module_id", "completed_at", "day1_due_at", "day1_status", "day3_due_at", "day3_status", "day7_due_at", "day7_status", "created_at", "updated_at"],
  user_revision_attempts: ["id", "user_id", "revision_module_id", "topic_id", "mcq_ids", "answers", "score", "total_questions", "time_taken", "attempted_at"],
  news_posts: ["id", "title", "body", "image_url", "status", "platform", "created_by", "created_at", "updated_at", "published_at"],
  questions: ["id", "module_id", "question", "options", "correct_answer_index", "svg_code", "display_order", "created_at", "explanation", "difficulty", "status", "created_by", "updated_at", "image_key"],
  exam_attempts: ["id", "user_id", "module_id", "started_at", "expires_at", "status", "violation_count", "last_activity", "created_at"],
  placement_mission_cycles: ["id", "name", "is_active", "created_at", "platform"],
  placement_mission_attempts: ["id", "user_id", "module_id", "cycle_id", "started_at", "expires_at", "submitted_at", "status", "answers", "score", "accuracy", "completion_time", "xp_earned", "speed_bonus", "is_valid", "created_at"],
  leaderboard_snapshots: ["id", "cycle_id", "rank", "user_id", "user_name", "xp", "accuracy", "completion_time", "badge", "calculated_at"],
  settings: ["id", "contact_number", "whatsapp_number", "upi_id", "bank_details", "instructions", "qr_code", "payment_number"],
  gate_branches: ["id", "name"],
  gate_papers: ["id", "title"],
  purchases: ["id", "user_id", "item_id", "item_type", "amount", "created_at"],
  payment_requests: ["id", "user_id", "user_name", "user_email", "transaction_id", "item_name", "item_id", "item_type", "amount", "status", "duration", "created_at"],
  admin_users: ["id", "email", "password", "role", "name", "allowed_platforms", "created_at"],
  content_managers: ["id", "email", "password", "role", "name", "allowed_platforms", "created_at"],
  exams: ["id", "title", "description", "created_at", "platform"],
};

const SORT_DIRECTIONS = ["ASC", "DESC"];

/**
 * Enhanced queryBuilder with platform filtering, parent-child cascades, and role bypass.
 *
 * Implements:
 * - A3: Strict table whitelist (companies, branches, hierarchy_nodes, modules, plans, revision_modules, exams, placement_mission_cycles).
 * - A5: Parent-child cascade matching.
 * - A9: Verified JWT admin/content_manager bypass (never filters out content for admins).
 */
const applyQueryModifiers = (
  baseQuery,
  reqQuery = {},
  defaultOrder = "created_at DESC",
  userBranchId = null,
  platform = null,
  userRole = null
) => {
  let sql = baseQuery;
  const values = [];
  let paramIndex = 1;
  const whereClauses = [];

  // Parse flexible context parameters (supports object or positional arguments)
  let resolvedBranchId = userBranchId;
  let resolvedPlatform = platform;
  let resolvedRole = userRole;

  if (typeof userBranchId === "object" && userBranchId !== null) {
    resolvedBranchId = userBranchId.userBranchId ?? userBranchId.branchId ?? null;
    resolvedPlatform = userBranchId.platform ?? platform ?? null;
    resolvedRole = userBranchId.userRole ?? userBranchId.role ?? userRole ?? null;
  }

  // Fallback to internal query context if passed via reqQuery
  if (!resolvedPlatform && reqQuery._platform) {
    resolvedPlatform = reqQuery._platform;
  }
  if (!resolvedRole && reqQuery._userRole) {
    resolvedRole = reqQuery._userRole;
  }

  // Determine which whitelisted table is queried (if any)
  let matchedTable = null;
  let tableAlias = null;

  if (sql.includes("FROM companies")) {
    matchedTable = "companies";
    tableAlias = "companies";
  } else if (sql.includes("FROM branches")) {
    matchedTable = "branches";
    tableAlias = "branches";
  } else if (sql.includes("FROM hierarchy_nodes")) {
    matchedTable = "hierarchy_nodes";
    tableAlias = "hierarchy_nodes";
  } else if (sql.includes("FROM modules m")) {
    matchedTable = "modules";
    tableAlias = "m";
  } else if (sql.includes("FROM modules")) {
    matchedTable = "modules";
    tableAlias = "modules";
  } else if (sql.includes("FROM plans")) {
    matchedTable = "plans";
    tableAlias = "plans";
  } else if (sql.includes("FROM revision_modules rm")) {
    matchedTable = "revision_modules";
    tableAlias = "rm";
  } else if (sql.includes("FROM revision_modules")) {
    matchedTable = "revision_modules";
    tableAlias = "revision_modules";
  } else if (sql.includes("FROM exams")) {
    matchedTable = "exams";
    tableAlias = "exams";
  } else if (sql.includes("FROM placement_mission_cycles")) {
    matchedTable = "placement_mission_cycles";
    tableAlias = "placement_mission_cycles";
  }

  // A3 & A9: Apply platform filter ONLY to whitelisted tables, and NEVER for admin/content_manager
  const isAdminOrManager = resolvedRole === "admin" || resolvedRole === "content_manager";
  if (!isAdminOrManager && matchedTable && resolvedPlatform) {
    const platformFilter = getPlatformSqlFilter(matchedTable, resolvedPlatform, paramIndex, tableAlias);
    if (platformFilter) {
      whereClauses.push(platformFilter.sql);
      values.push(...platformFilter.values);
      paramIndex += platformFilter.values.length;
    }
  }

  // Branch-Based access filtering
  if (resolvedBranchId) {
    if (sql.includes("FROM companies")) {
      whereClauses.push(`(
        EXISTS (
          SELECT 1 FROM company_branch_mappings cbm
          WHERE cbm.company_id = companies.id
            AND (cbm.assignment_scope = 'ALL' OR cbm.branch_id = $${paramIndex++})
        )
        OR NOT EXISTS (
          SELECT 1 FROM company_branch_mappings cbm2
          WHERE cbm2.company_id = companies.id
        )
      )`);
      values.push(resolvedBranchId);
    } else if (sql.includes("FROM modules")) {
      whereClauses.push(`(
        (m.module_type = 'company' AND (
          EXISTS (
            SELECT 1 FROM company_branch_mappings cbm
            WHERE cbm.company_id = m.parent_id
              AND (cbm.assignment_scope = 'ALL' OR cbm.branch_id = $${paramIndex++})
          ) OR NOT EXISTS (
            SELECT 1 FROM company_branch_mappings cbm2
            WHERE cbm2.company_id = m.parent_id
          )
        ))
        OR
        (m.module_type != 'company' AND (
          EXISTS (
            SELECT 1 FROM content_branch_mappings cobm
            WHERE cobm.content_id = m.id AND cobm.content_type = 'module'
              AND (cobm.assignment_scope = 'ALL' OR cobm.branch_id = $${paramIndex++})
          ) OR NOT EXISTS (
            SELECT 1 FROM content_branch_mappings cobm2
            WHERE cobm2.content_id = m.id AND cobm2.content_type = 'module'
          )
        ))
      )`);
      values.push(resolvedBranchId, resolvedBranchId);
    } else if (sql.includes("FROM hierarchy_nodes")) {
      whereClauses.push(`(
        EXISTS (
          SELECT 1 FROM content_branch_mappings cobm
          WHERE cobm.content_id = hierarchy_nodes.id AND cobm.content_type = 'hierarchy_node'
            AND (cobm.assignment_scope = 'ALL' OR cobm.branch_id = $${paramIndex++})
        )
        OR NOT EXISTS (
          SELECT 1 FROM content_branch_mappings cobm2
          WHERE cobm2.content_id = hierarchy_nodes.id AND cobm2.content_type = 'hierarchy_node'
        )
      )`);
      values.push(resolvedBranchId);
    }
  }

  // SEC-005: Column allowlist — only allowlisted DB columns may be used in where_* filters.
  // Parse where clauses
  for (const key of Object.keys(reqQuery)) {
    if (key.startsWith("where_")) {
      const field = key.replace("where_", "");
      const valStr = reqQuery[key];
      const colonIdx = valStr.indexOf(":");
      if (colonIdx !== -1) {
        const op = valStr.substring(0, colonIdx);
        const val = valStr.substring(colonIdx + 1);

        let sqlOp = "=";
        if (op === "==") sqlOp = "=";
        else if (op === "!=") sqlOp = "!=";
        else if (op === ">") sqlOp = ">";
        else if (op === "<") sqlOp = "<";

        // Map camelCase fields to snake_case for DB columns if necessary
        const colName = field === "parentId" ? "parent_id" :
                        field === "moduleType" ? "module_type" :
                        field === "accessType" ? "access_type" :
                        field === "isPlacementMission" ? "is_placement_mission" :
                        field === "cycleId" ? "cycle_id" : field;

        // SEC-005: Reject non-allowlisted column names
        if (!COLUMN_ALLOWLIST[matchedTable || "users"]?.includes(colName)) {
          throw new ApiError(400, `Invalid filter field: ${field}`);
        }

        const dbField = sql.includes("FROM modules m") ? `m.${colName}` : colName;

        if (val === "null" || val === "undefined" || val === "") {
          if (sqlOp === "=") {
            whereClauses.push(`(${dbField} IS NULL OR ${dbField} = '')`);
          } else {
            whereClauses.push(`(${dbField} IS NOT NULL AND ${dbField} != '')`);
          }
        } else {
          whereClauses.push(`${dbField} ${sqlOp} $${paramIndex++}`);
          values.push(val);
        }
      }
    }
  }

  if (whereClauses.length > 0) {
    const lastFromIndex = sql.toLowerCase().lastIndexOf("from ");
    const outerWhereIndex = sql.toLowerCase().indexOf("where", lastFromIndex);

    if (outerWhereIndex !== -1) {
      sql += " AND " + whereClauses.join(" AND ");
    } else {
      sql += " WHERE " + whereClauses.join(" AND ");
    }
  }

  // Parse orderBy
  let orderBy = defaultOrder;
  if (reqQuery.orderBy) {
    const field = reqQuery.orderBy;
    const rawDir = (reqQuery.orderDir || "asc").toUpperCase();

    // SEC-005: Validate sort direction strictly
    if (!SORT_DIRECTIONS.includes(rawDir)) {
      throw new ApiError(400, `Invalid sort direction: ${reqQuery.orderDir}. Must be 'ASC' or 'DESC'.`);
    }

    // Map camelCase fields to snake_case for DB columns if necessary
    const colName = field === "createdAt" ? "created_at" : (field === "displayOrder" ? "display_order" : field);

    // SEC-005: Reject non-allowlisted sort column names
    if (!COLUMN_ALLOWLIST[matchedTable || "users"]?.includes(colName)) {
      throw new ApiError(400, `Invalid sort field: ${field}`);
    }

    const dbField = sql.includes("FROM modules m") ? `m.${colName}` : colName;
    orderBy = `${dbField} ${rawDir}`;
  }

  if (orderBy) {
    sql += ` ORDER BY ${orderBy}`;
  }

  // Parse limit & offset for server-side pagination
  if (reqQuery.limit !== undefined) {
    const limitVal = Math.min(Math.max(1, parseInt(reqQuery.limit, 10) || 20), 500);
    sql += ` LIMIT $${paramIndex++}`;
    values.push(limitVal);

    if (reqQuery.offset !== undefined) {
      const offsetVal = Math.max(0, parseInt(reqQuery.offset, 10) || 0);
      sql += ` OFFSET $${paramIndex++}`;
      values.push(offsetVal);
    } else if (reqQuery.page !== undefined) {
      const pageVal = Math.max(1, parseInt(reqQuery.page, 10) || 1);
      const offsetVal = (pageVal - 1) * limitVal;
      sql += ` OFFSET $${paramIndex++}`;
      values.push(offsetVal);
    }
  }

  return { sql, values };
};

module.exports = {
  applyQueryModifiers,
  WHITELISTED_PLATFORM_TABLES,
  COLUMN_ALLOWLIST,
};
