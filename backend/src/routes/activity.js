const express = require('express');
const { pool } = require('../database');
const { authMiddleware } = require('../middleware/auth');
const { ah } = require('../lib/http');

const router = express.Router();
router.use(authMiddleware);

// GET /api/activity?search=&limit=
router.get('/', ah(async (req, res) => {
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 300, 1), 1000);
  const params = [req.user.tenantId];
  let where = 'tenant_id = $1';
  if (typeof req.query.search === 'string' && req.query.search.trim()) {
    params.push(`%${req.query.search.trim().slice(0, 100)}%`);
    where += ` AND (action ILIKE $2 OR user_name ILIKE $2)`;
  }
  params.push(limit);
  const r = await pool.query(
    `SELECT id, user_name, action, entity_type, entity_id, created_at FROM activity_log
     WHERE ${where} ORDER BY created_at DESC LIMIT $${params.length}`,
    params
  );
  res.json(r.rows);
}));

module.exports = router;
