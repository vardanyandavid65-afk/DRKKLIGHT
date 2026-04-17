const express = require('express');
const runCode = require('../utils/runCode');
const router = express.Router();

// POST /api/execute
router.post('/', async (req, res) => {
  const { language, sourceCode } = req.body;

  if (!language || !sourceCode) {
    return res.status(400).json({ message: req.t('language_and_source_required') });
  }

  try {
    const result = await runCode(language, sourceCode);
    res.json({ run: result });
  } catch (error) {
    console.error('Code execution failed:', error.message);
    res.status(500).json({ message: 'Execution failed' });
  }
});

module.exports = router;
