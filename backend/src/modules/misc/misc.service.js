const { pool } = require("../../database/connection");
const crypto = require("crypto");
const { applyQueryModifiers } = require("../../utils/queryBuilder");

class MiscService {
  async getSettings(id) {
    const result = await pool.query(
      `SELECT id, 
              contact_number AS "contactNumber", 
              whatsapp_number AS "whatsappNumber", 
              upi_id AS "upiId", 
              bank_details AS "bankDetails", 
              instructions,
              qr_code AS "qrCode",
              payment_number AS "paymentNumber"
       FROM settings 
       WHERE id = $1`,
      [id]
    );
    if (result.rows.length === 0) {
      return {};
    }
    return result.rows[0];
  }

  async saveSettings(id, body) {
    const { contactNumber, whatsappNumber, upiId, bankDetails, instructions, qrCode, paymentNumber } = body;
    await pool.query(
      `INSERT INTO settings (id, contact_number, whatsapp_number, upi_id, bank_details, instructions, qr_code, payment_number)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (id) DO UPDATE
       SET contact_number = EXCLUDED.contact_number, whatsapp_number = EXCLUDED.whatsapp_number,
           upi_id = EXCLUDED.upi_id, bank_details = EXCLUDED.bank_details, instructions = EXCLUDED.instructions,
           qr_code = EXCLUDED.qr_code, payment_number = EXCLUDED.payment_number`,
      [
        id, 
        contactNumber || null, 
        whatsappNumber || null, 
        upiId || null, 
        bankDetails || null, 
        instructions || null, 
        qrCode || null, 
        paymentNumber || null
      ]
    );
    return { success: true };
  }

  async getStats() {
    const [totalStudentsRes, result] = await Promise.all([
      pool.query("SELECT COUNT(*) FROM users WHERE role = 'student'"),
      pool.query(`
        SELECT m.title AS "moduleName", COALESCE(ROUND(AVG(s.score)), 0) AS "avgScore"
        FROM modules m
        LEFT JOIN first_attempts s ON s.module_id = m.id
        GROUP BY m.id, m.title
      `),
    ]);
    const totalStudents = parseInt(totalStudentsRes.rows[0].count, 10);
    const chartData = result.rows.map(row => ({
      moduleName: row.moduleName,
      avgScore: parseInt(row.avgScore, 10)
    }));

    return { totalStudents, chartData };
  }

  async logSecurityEvent(user, { eventType, details }) {
    const userId = user ? user.id : null;
    const userEmail = user ? user.email : null;

    let userName = "Unknown Student";
    if (userId) {
      const userRes = await pool.query(
        "SELECT name FROM users WHERE id = $1 UNION SELECT name FROM admin_users WHERE id = $1 UNION SELECT name FROM content_managers WHERE id = $1",
        [userId]
      );
      if (userRes.rows.length > 0) {
        userName = userRes.rows[0].name;
      }
    }

    const logId = crypto.randomUUID();
    await pool.query(
      `INSERT INTO security_logs (id, user_id, user_name, user_email, event_type, details)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [logId, userId, userName, userEmail, eventType, details || ""]
    );
    return { success: true };
  }

  async getSecurityLogs(user) {
    const userId = user ? user.id : null;
    const adminCheck = await pool.query(
      "SELECT id FROM admin_users WHERE id = $1 UNION SELECT id FROM content_managers WHERE id = $1",
      [userId]
    );
    if (adminCheck.rows.length === 0) {
      throw new Error("Unauthorized access to security logs.");
    }

    const result = await pool.query("SELECT * FROM security_logs ORDER BY created_at DESC LIMIT 150");
    return result.rows.map(row => ({
      id: row.id,
      userId: row.user_id,
      userName: row.user_name,
      userEmail: row.user_email,
      eventType: row.event_type,
      details: row.details,
      createdAt: row.created_at
    }));
  }

  async getFeedbacks(query) {
    const baseQuery = `
      SELECT 
        id, 
        user_id AS "userId", 
        user_name AS "userName", 
        user_email AS "userEmail", 
        feedback_type AS "feedbackType", 
        message, 
        created_at AS "createdAt"
      FROM feedbacks
    `;
    const { sql, values } = applyQueryModifiers(baseQuery, query, 'created_at DESC');
    const result = await pool.query(sql, values);
    return result.rows;
  }

  async createFeedback(body) {
    const { id, userId, userName, userEmail, feedbackType, category, message } = body;
    const feedbackId = id || crypto.randomUUID();
    // FUNC-012: Mobile sends `category`; Web sends `feedbackType`. Accept both.
    const resolvedType = feedbackType || category || "general";
    await pool.query(
      `INSERT INTO feedbacks (id, user_id, user_name, user_email, feedback_type, message)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (id) DO NOTHING`,
      [feedbackId, userId, userName, userEmail, resolvedType, message]
    );
    return { success: true };
  }

  async deleteFeedback(id) {
    await pool.query("DELETE FROM feedbacks WHERE id = $1", [id]);
    return { success: true };
  }

  // FUNC-005: Access requests retain item metadata and are granted atomically on approval
  async getAccessRequests() {
    const result = await pool.query(
      `SELECT id,
              user_id AS "userId",
              user_name AS "userName",
              user_email AS "userEmail",
              item_id AS "itemId",
              item_type AS "itemType",
              item_name AS "itemName",
              status,
              created_at AS "createdAt"
         FROM access_requests
        ORDER BY created_at DESC`
    );
    return result.rows;
  }

  async getMyAccessRequests(userId) {
    if (!userId) return [];
    const result = await pool.query(
      `SELECT id,
              user_id AS "userId",
              item_id AS "itemId",
              item_type AS "itemType",
              item_name AS "itemName",
              status,
              created_at AS "createdAt"
         FROM access_requests
        WHERE user_id = $1
        ORDER BY created_at DESC`,
      [userId]
    );
    return result.rows;
  }

  async createAccessRequest(body, currentUser) {
    const userId = currentUser?.id;
    if (!userId) {
      const err = new Error("Authentication required.");
      err.statusCode = 401;
      throw err;
    }
    const { id, itemId, itemType, itemName } = body || {};
    if (!itemId || !itemType) {
      const err = new Error("itemId and itemType are required.");
      err.statusCode = 400;
      throw err;
    }

    // Reuse an existing pending request for the same item instead of duplicating
    const existing = await pool.query(
      `SELECT id FROM access_requests
        WHERE user_id = $1 AND item_id = $2 AND status = 'pending'
        LIMIT 1`,
      [userId, String(itemId)]
    );
    if (existing.rows.length > 0) {
      return { success: true, requestId: existing.rows[0].id, existing: true };
    }

    const reqId = id || crypto.randomUUID();
    await pool.query(
      `INSERT INTO access_requests
         (id, user_id, user_name, user_email, item_id, item_type, item_name, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'pending')`,
      [
        reqId,
        userId,
        currentUser.name || body?.userName || null,
        currentUser.email || body?.userEmail || null,
        String(itemId),
        String(itemType),
        itemName || null,
      ]
    );
    return { success: true, requestId: reqId };
  }

  async updateAccessRequest(id, status, currentUser) {
    if (!["approved", "rejected"].includes(status)) {
      const err = new Error("Status must be 'approved' or 'rejected'.");
      err.statusCode = 400;
      throw err;
    }

    const client = await pool.connect();
    let request;
    try {
      await client.query("BEGIN");
      const reqRes = await client.query(
        "SELECT * FROM access_requests WHERE id = $1 FOR UPDATE",
        [id]
      );
      if (reqRes.rows.length === 0) {
        const err = new Error("Access request not found.");
        err.statusCode = 404;
        throw err;
      }
      request = reqRes.rows[0];
      if (request.status !== "pending") {
        const err = new Error("Only pending access requests can be updated.");
        err.statusCode = 400;
        throw err;
      }

      if (status === "approved" && request.item_id) {
        const itemType = String(request.item_type || "module").toLowerCase();
        const itemId = String(request.item_id);
        const userId = request.user_id;

        if (itemType === "company") {
          await client.query(
            `UPDATE users
                SET purchased_companies = CASE
                      WHEN COALESCE(purchased_companies, '[]'::jsonb) @> to_jsonb($1::text)
                        THEN COALESCE(purchased_companies, '[]'::jsonb)
                      ELSE COALESCE(purchased_companies, '[]'::jsonb) || to_jsonb($1::text)
                    END,
                    updated_at = CURRENT_TIMESTAMP
              WHERE id = $2`,
            [itemId, userId]
          );
        } else {
          const columnMap = {
            module: "granted_module_access",
            general_module: "granted_module_access",
            subject: "granted_subject_access",
            general_subject: "granted_subject_access",
            topic: "granted_topic_access",
            general_topic: "granted_topic_access",
            branch: "granted_exam_access",
            general_branch: "granted_exam_access",
            exam: "granted_exam_access",
            general_exam: "granted_exam_access",
          };
          const column = columnMap[itemType];
          if (column) {
            await client.query(
              `UPDATE users
                  SET ${column} = jsonb_set(COALESCE(${column}, '{}'::jsonb), ARRAY[$1], 'null'::jsonb, TRUE),
                      updated_at = CURRENT_TIMESTAMP
                WHERE id = $2`,
              [itemId, userId]
            );
          }
        }
      }

      await client.query(
        "UPDATE access_requests SET status = $1 WHERE id = $2",
        [status, id]
      );
      await client.query("COMMIT");
    } catch (err) {
      try {
        await client.query("ROLLBACK");
      } catch (_) {}
      throw err;
    } finally {
      client.release();
    }

    try {
      const { dbCache } = require("../../services/accessChecker.service");
      dbCache.delete(`user:${request.user_id}`);
    } catch (_) {}

    return { success: true, status };
  }

  async getPurchases(query = {}) {
    const limit = Math.min(Math.max(1, parseInt(query.limit, 10) || 50), 200);
    const page = Math.max(1, parseInt(query.page, 10) || 1);
    const offset = (page - 1) * limit;

    const result = await pool.query(
      "SELECT * FROM purchases ORDER BY created_at DESC LIMIT $1 OFFSET $2",
      [limit, offset]
    );
    return result.rows;
  }

  async getAuditLogs(query = {}) {
    const limit = Math.min(Math.max(1, parseInt(query.limit, 10) || 100), 500);
    const page = Math.max(1, parseInt(query.page, 10) || 1);
    const offset = (page - 1) * limit;

    const result = await pool.query(
      `SELECT id, user_id AS "userId", user_name AS "userName", user_email AS "userEmail",
              event_type AS "eventType", details, created_at AS "createdAt"
       FROM security_logs 
       ORDER BY created_at DESC 
       LIMIT $1 OFFSET $2`,
      [limit, offset]
    );
    return result.rows;
  }
  async getNotifications(userId) {
    if (!userId) return [];
    const result = await pool.query(
      "SELECT * FROM notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50",
      [userId]
    );
    return result.rows.map((n) => ({
      id: n.id,
      title: n.title,
      message: n.message,
      type: n.type,
      topicId: n.topic_id,
      moduleId: n.module_id,
      isRead: n.is_read,
      createdAt: n.created_at
    }));
  }

  async markNotificationRead(id, userId) {
    await pool.query("UPDATE notifications SET is_read = TRUE WHERE id = $1 AND user_id = $2", [id, userId]);
    return { success: true };
  }

  async markAllNotificationsRead(userId) {
    if (!userId) return { success: true };
    await pool.query("UPDATE notifications SET is_read = TRUE WHERE user_id = $1", [userId]);
    return { success: true };
  }

  /** PERF-002: Bulk insert notifications using INSERT ... SELECT pattern.
   *  Accepts an array of notification objects and inserts only those
   *  that don't already exist (based on id + user_id uniqueness).
   */
  async bulkCreateNotifications(body) {
    const { notifications, userId } = body || {};
    if (!userId || !Array.isArray(notifications) || notifications.length === 0) return { success: true };

    // Use a single INSERT with multiple VALUES for bulk insert,
    // with ON CONFLICT DO NOTHING to skip duplicates.
    const values = notifications.map(n => [n.id, userId, n.title, n.message, n.type, n.topic_id, n.module_id, n.is_read ? true : false, n.created_at]);
    await pool.query(`
      INSERT INTO notifications (id, user_id, title, message, type, topic_id, module_id, is_read, created_at)
      VALUES ${values.map((_, i) => `($${i * 9 + 1}, $${i * 9 + 2}, $${i * 9 + 3}, $${i * 9 + 4}, $${i * 9 + 5}, $${i * 9 + 6}, $${i * 9 + 7}, $${i * 9 + 8}, $${i * 9 + 9})`).join(", ")}
      ON CONFLICT (id) DO NOTHING`,
      values.flat()
    );
    return { success: true, inserted: notifications.length };
  }
}

module.exports = new MiscService();
