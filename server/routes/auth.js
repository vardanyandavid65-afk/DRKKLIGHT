const express = require('express');
const router = express.Router();
const db = require('../db');

// POST /api/auth/signup
router.post('/signup', async (req, res) => {
  const { email, password, fullName } = req.body;
  if (!email || !password) {
    return res.status(400).json({ message: req.t('email_password_required') });
  }

  try {
    const existing = await db.query('SELECT * FROM users WHERE email = $1', [email]);
    if (existing.rowCount > 0) {
      return res.status(400).json({ message: req.t('user_exists') });
    }

    const result = await db.query(
      'INSERT INTO users (email, password, full_name) VALUES ($1, $2, $3) RETURNING id, email, full_name',
      [email, password, fullName ? fullName.trim() : null]
    );

    const newUser = result.rows[0];
    res.status(201).json({ message: req.t('user_created'), user: newUser });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: req.t('server_error') });
  }
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
  const { email, password } = req.body;
  
  try {
    const result = await db.query('SELECT * FROM users WHERE email = $1 AND password = $2', [email, password]);
    
    if (result.rowCount === 0) {
      return res.status(401).json({ message: req.t('invalid_credentials') });
    }

    let user = result.rows[0];
    
    // Streak Logic
    const today = new Date();
    const lastActive = new Date(user.last_active_date);
    
    // Reset time components for correct day difference
    today.setHours(0,0,0,0);
    lastActive.setHours(0,0,0,0);
    
    const diffTime = Math.abs(today - lastActive);
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)); 
    
    let newStreak = user.streak_days;
    let shouldUpdate = false;

    if (diffDays === 1) {
        newStreak += 1;
        shouldUpdate = true;
    } else if (diffDays > 1) {
        newStreak = 1;
        shouldUpdate = true;
    } else if (diffDays === 0 && user.streak_days === 0) {
        // First login ever or restart
        newStreak = 1;
        shouldUpdate = true;
    }

    if (shouldUpdate) {
        const updateRes = await db.query(
            'UPDATE users SET streak_days = $1, last_active_date = CURRENT_DATE WHERE id = $2 RETURNING *',
            [newStreak, user.id]
        );
        user = updateRes.rows[0];
    }
    
    // Return a cheat-token (base64 of ID)
    const token = Buffer.from(String(user.id)).toString('base64');
    res.json({ token, user });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: req.t('server_error') });
  }
});

// GET /api/auth/me (Fetch current user data)
router.get('/me', async (req, res) => {
    const authHeader = req.headers['authorization'];
    if (!authHeader) return res.status(401).json({ message: req.t('no_token_provided') });

    const token = authHeader.split(' ')[1];
    if (!token) return res.status(401).json({ message: req.t('no_token_provided') });

    try {
        // Decode cheat-token (base64 ID)
        const userId = Buffer.from(token, 'base64').toString('ascii');
        
        const result = await db.query('SELECT * FROM users WHERE id = $1', [userId]);
        if (result.rowCount === 0) return res.status(404).json({ message: req.t('user_not_found') });

        res.json(result.rows[0]);
    } catch (err) {
        console.error(err);
        res.status(500).json({ message: req.t('server_error') });
    }
});

module.exports = router;
