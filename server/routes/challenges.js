const express = require('express');
const router = express.Router();
const db = require('../db');
const axios = require('axios');

// GET /api/challenges
router.get('/', async (req, res) => {
    try {
        const lang = req.lang || 'en';
        const query = `
            SELECT id, 
                   COALESCE(title_${lang}, title_en) as title, 
                   COALESCE(description_${lang}, description_en) as description, 
                   difficulty, xp_reward, language 
            FROM challenges ORDER BY id ASC
        `;
        const result = await db.query(query);
        res.json(result.rows);
    } catch (err) {
        console.error(err);
        res.status(500).json({ message: req.t ? req.t('server_error') : 'Server error' });
    }
});

// GET /api/challenges/:id
router.get('/:id', async (req, res) => {
    try {
        const lang = req.lang || 'en';
        const query = `
            SELECT id, 
                   COALESCE(title_${lang}, title_en) as title, 
                   COALESCE(description_${lang}, description_en) as description, 
                   starter_code, test_code, xp_reward, language, difficulty
            FROM challenges WHERE id = $1
        `;
        const result = await db.query(query, [req.params.id]);
        if (result.rowCount === 0) return res.status(404).json({ message: req.t ? req.t('quiz_not_found') : 'Not found' });
        res.json(result.rows[0]);
    } catch (err) {
        console.error(err);
        res.status(500).json({ message: req.t ? req.t('server_error') : 'Server error' });
    }
});

// POST /api/challenges/:id/submit
router.post('/:id/submit', async (req, res) => {
    const { code, userId } = req.body;
    const challengeId = req.params.id;

    if (!code || !userId) return res.status(400).json({ message: 'Code and User ID required' });

    try {
        const challengeRes = await db.query('SELECT * FROM challenges WHERE id = $1', [challengeId]);
        if (challengeRes.rowCount === 0) return res.status(404).json({ message: 'Challenge not found' });
        const challenge = challengeRes.rows[0];

        // Combine logic + test
        const finalCode = code + '\n\n' + challenge.test_code;

        // Execute via Piston (Public API)
        const response = await axios.post('https://emkc.org/api/v2/piston/execute', {
            language: challenge.language,
            version: '18.15.0', // Hardcoded for JS for now
            files: [{ content: finalCode }]
        });

        const output = response.data.run.stdout;
        const isPassed = output.includes("Passed") && !output.includes("Failed");
        
        // Record Attempt
        await db.query(
            'INSERT INTO user_attempts (user_id, challenge_id, code, passed) VALUES ($1, $2, $3, $4)', 
            [userId, challengeId, code, isPassed]
        );

        if (isPassed) {
            // Award XP
            await db.query('UPDATE users SET xp = xp + $1 WHERE id = $2', [challenge.xp_reward, userId]);
            
            // Check Level Up (Simple logic: Level = XP / 100)
            await db.query('UPDATE users SET level = floor(xp / 100) + 1 WHERE id = $1', [userId]);

            return res.json({ passed: true, output, xp_gained: challenge.xp_reward });
        } else {
            return res.json({ passed: false, output });
        }

    } catch (err) {
        console.error(err);
        res.status(500).json({ message: req.t ? req.t('failed_exe') : 'Execution failed' });
    }
});

module.exports = router;
