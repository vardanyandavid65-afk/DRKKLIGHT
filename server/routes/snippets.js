const express = require('express');
const router = express.Router();
const db = require('../db');
const crypto = require('crypto');

// Helper to generate short ID
const generateId = (length = 8) => {
  return crypto.randomBytes(Math.ceil(length / 2)).toString('hex').slice(0, length);
};

// POST /api/snippets - Save snippet
router.post('/', async (req, res) => {
  const { language, sourceCode } = req.body;
  if (!language || !sourceCode) {
    return res.status(400).json({ message: req.t('language_and_source_required') });
  }

  try {
    const id = generateId();
    await db.query(
      'INSERT INTO snippets (id, language, source_code) VALUES ($1, $2, $3)',
      [id, language, sourceCode]
    );
    res.status(201).json({ id });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: req.t('server_error') });
  }
});

// GET /api/snippets/:id - Get snippet
router.get('/:id', async (req, res) => {
  try {
    const result = await db.query('SELECT * FROM snippets WHERE id = $1', [req.params.id]);
    if (result.rowCount === 0) {
      return res.status(404).json({ message: req.t('snippet_not_found') });
    }
    res.json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: req.t('server_error') });
  }
});

module.exports = router;
