const crypto = require("crypto");
const { pool } = require("../../database/connection");

/**
 * FUNC-007: Consolidated spaced-repetition scheduler.
 * Marks due schedules as 'notified' and creates student notifications.
 * 'notified' remains a visible/open status in getUserRevisionSchedules until
 * the student actually completes the revision test.
 */
const processDueRevisions = async () => {
  try {
    const dueRes = await pool.query(`
      SELECT urs.*, rm.title AS rm_title, hn.name AS topic_name
      FROM user_revision_schedules urs
      LEFT JOIN revision_modules rm ON rm.topic_id = urs.topic_id
      LEFT JOIN hierarchy_nodes hn ON urs.topic_id = hn.id
      WHERE (urs.day1_status IN ('pending', 'due') AND urs.day1_due_at <= NOW())
         OR (urs.day3_status IN ('pending', 'due') AND urs.day3_due_at <= NOW())
         OR (urs.day7_status IN ('pending', 'due') AND urs.day7_due_at <= NOW())
    `);

    for (const rev of dueRes.rows) {
      const topicTitle = rev.rm_title || rev.topic_name || "Topic Revision";

      const stages = [
        {
          statusKey: "day1_status",
          dueKey: "day1_due_at",
          title: "Day 1 Revision Check",
          message: `Do the Revision of topic: ${topicTitle}. Lock in what you learned yesterday!`,
          column: "day1_status",
        },
        {
          statusKey: "day3_status",
          dueKey: "day3_due_at",
          title: "Module Revision (Day 3)",
          message: `2 days have passed since you revised ${topicTitle}. Take a quick recap test!`,
          column: "day3_status",
        },
        {
          statusKey: "day7_status",
          dueKey: "day7_due_at",
          title: "Weekly Recap (Day 7)",
          message: `1 week milestone! Quickly revise ${topicTitle} to retain it long-term.`,
          column: "day7_status",
        },
      ];

      for (const st of stages) {
        const status = rev[st.statusKey];
        const dueAt = rev[st.dueKey];
        if ((status === "pending" || status === "due") && dueAt && new Date(dueAt) <= new Date()) {
          await pool.query(
            `INSERT INTO notifications (id, user_id, title, message, type, topic_id, module_id, created_at)
             VALUES ($1, $2, $3, $4, 'revision', $5, $6, NOW())`,
            [
              crypto.randomUUID(),
              rev.user_id,
              st.title,
              st.message,
              rev.topic_id,
              rev.module_id,
            ]
          );
          // st.column is restricted to the allowlisted literals above
          await pool.query(
            `UPDATE user_revision_schedules SET ${st.column} = 'notified', updated_at = NOW() WHERE id = $1`,
            [rev.id]
          );
        }
      }
    }
  } catch (err) {
    console.error("processDueRevisions error:", err.message);
  }
};

module.exports = { processDueRevisions };
