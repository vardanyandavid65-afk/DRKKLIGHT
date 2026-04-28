const express = require('express');
const router = express.Router();
const db = require('../db');

// GET /api/articles
router.get('/', async (req, res) => {
  try {
    const lang = req.lang || 'en';
    const query = `
      SELECT id, 
             COALESCE(title_${lang}, title_en, title) as title, 
             COALESCE(description_${lang}, description_en, description) as description,
             COALESCE(content_${lang}, content_en, content) as content, 
             COALESCE(category_${lang}, category_en, category) as category, 
             views, likes, time_to_read, video_id, is_featured, featured_order
      FROM articles
      ORDER BY is_featured DESC, featured_order ASC NULLS LAST, id ASC
    `;
    const result = await db.query(query);
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: req.t('server_error') });
  }
});

// GET /api/articles/:id
router.get('/:id', async (req, res) => {
  try {
    const lang = req.lang || 'en';
    const query = `
      SELECT id, 
             COALESCE(title_${lang}, title_en, title) as title, 
             COALESCE(description_${lang}, description_en, description) as description,
             COALESCE(content_${lang}, content_en, content) as content, 
             COALESCE(category_${lang}, category_en, category) as category, 
             views, likes, time_to_read, video_id, is_featured, featured_order
      FROM articles WHERE id = $1
    `;
    const result = await db.query(query, [req.params.id]);
    if (result.rowCount === 0) return res.status(404).json({ message: req.t('article_not_found') });
    res.json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: req.t('server_error') });
  }
});

// Update View Count
router.post('/:id/view', async (req, res) => {
  const articleId = req.params.id;
  const ip = req.headers['x-forwarded-for'] || req.socket.remoteAddress;

  try {
    // Check if viewed in last 1 hour
    const check = await db.query(
        `SELECT * FROM article_view_logs 
         WHERE article_id = $1 AND ip_address = $2 
         AND viewed_at > NOW() - INTERVAL '1 hour'`,
        [articleId, ip]
    );

    if (check.rowCount > 0) {
        // Already viewed, ignore
        return res.json({ success: true, message: req.t('view_already_counted') });
    }

    // Log view and increment count
    await db.query('INSERT INTO article_view_logs (article_id, ip_address) VALUES ($1, $2)', [articleId, ip]);
    await db.query('UPDATE articles SET views = views + 1 WHERE id = $1', [articleId]);
    
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: req.t('database_error') });
  }
});

// Toggle Like
router.post('/:id/like', async (req, res) => {
  const userId = req.body.userId; 
  const articleId = req.params.id;

  if (!userId) return res.status(400).json({ message: req.t('user_id_required') });

  try {
    const check = await db.query('SELECT * FROM user_likes WHERE user_id = $1 AND article_id = $2', [userId, articleId]);
    
    if (check.rowCount > 0) {
      await db.query('DELETE FROM user_likes WHERE user_id = $1 AND article_id = $2', [userId, articleId]);
      await db.query('UPDATE articles SET likes = likes - 1 WHERE id = $1', [articleId]);
      res.json({ liked: false });
    } else {
      await db.query('INSERT INTO user_likes (user_id, article_id) VALUES ($1, $2)', [userId, articleId]);
      await db.query('UPDATE articles SET likes = likes + 1 WHERE id = $1', [articleId]);
      res.json({ liked: true });
    }
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: req.t('database_error') });
  }
});

// Check Like Status
router.get('/:id/like-status', async (req, res) => {
    const userId = req.query.userId;
    const articleId = req.params.id;
    if (!userId) return res.json({ liked: false });

    try {
        const check = await db.query('SELECT * FROM user_likes WHERE user_id = $1 AND article_id = $2', [userId, articleId]);
        res.json({ liked: check.rowCount > 0 });
    } catch (err) {
        res.status(500).json({ error: req.t('database_error') });
    }
});

// Get User Likes
router.get('/user-likes/:userId', async (req, res) => {
    try {
        const result = await db.query('SELECT article_id FROM user_likes WHERE user_id = $1', [req.params.userId]);
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: req.t('database_error') });
    }
});

module.exports = router;
