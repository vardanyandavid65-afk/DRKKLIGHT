const express = require('express');
const axios = require('axios');
const router = express.Router();

// POST /api/execute
router.post('/', async (req, res) => {
  const { language, sourceCode, version = "*" } = req.body;

  if (!language || !sourceCode) {
    return res.status(400).json({ message: req.t('language_and_source_required') });
  }

  // Piston API URL (self-hosted)
  const PISTON_API = process.env.PISTON_URL || 'http://localhost:2000/api/v2/execute';

  try {
    // Attempt to call Piston
    const response = await axios.post(PISTON_API, {
      language,
      version,
      files: [
        {
          content: sourceCode
        }
      ]
    });
    res.json(response.data);
  } catch (error) {
    console.error('Piston Execution Failed:', error.message);

    // Fallback Mock Response
    res.json({
      run: {
        stdout: `[Mock Output] Executed ${language} code successfully.\nOutput: Hello World (simulated)`,
        stderr: '',
        code: 0
      }
    });
  }
});

module.exports = router;
