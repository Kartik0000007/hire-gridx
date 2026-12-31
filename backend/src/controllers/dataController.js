// Data controller for bulk and single operations (HG-041)
const { Pool } = require("pg");
const pool = new Pool();

 // Save multiple modules at once (already bulk-friendly)
exports.saveModules = async (req, res) => {
  try {
    const { modules } = req.body;
    if (!modules || !Array.isArray(modules)) {
      return res.status(400).json({ error: "Modules array is required" });
    }

    const client = await pool.connect();
    try {
      for (const module of modules) {
        const { id, displayOrder } = module;
        if (id) {
          await client.query(
            "UPDATE modules SET display_order = $1 WHERE id = $2",
            [displayOrder, id]
          );
        }
      }
      res.json({ success: true, count: modules.length });
    } finally {
      client.release();
    }
  } catch (err) {
    console.error("Save modules error:", err.message);
    res.status(500).json({ error: err.message });
  }
};

// Save multiple companies at once (HG-041 bulk fix)
exports.saveCompaniesBulk = async (req, res) => {
  try {
    const { companies } = req.body;
    if (!companies || !Array.isArray(companies)) {
      return res.status(400).json({ error: "Companies array is required" });
    }

    const client = await pool.connect();
    try {
      for (const company of companies) {
        const { id, display_order } = company;
        if (id) {
          await client.query(
            "UPDATE companies SET display_order = $1 WHERE id = $2",
            [display_order, id]
          );
        }
      }
      res.json({ success: true, count: companies.length });
    } finally {
      client.release();
    }
  } catch (err) {
    console.error("Save companies bulk error:", err.message);
    res.status(500).json({ error: err.message });
  }
};

// Save multiple hierarchy-nodes at once (HG-041 bulk fix)
exports.saveHierarchyNodesBulk = async (req, res) => {
  try {
    const { nodes } = req.body;
    if (!nodes || !Array.isArray(nodes)) {
      return res.status(400).json({ error: "Nodes array is required" });
    }

    const client = await pool.connect();
    try {
      for (const node of nodes) {
        const { id, display_order } = node;
        if (id) {
          await client.query(
            "UPDATE hierarchy_nodes SET display_order = $1 WHERE id = $2",
            [display_order, id]
          );
        }
      }
      res.json({ success: true, count: nodes.length });
    } finally {
      client.release();
    }
  } catch (err) {
    console.error("Save hierarchy nodes bulk error:", err.message);
    res.status(500).json({ error: err.message });
  }
};
