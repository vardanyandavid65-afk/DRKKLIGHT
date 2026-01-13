const express = require('express');
const router = express.Router();
const db = require('../db');

// GET /api/quizzes
router.get('/', async (req, res) => {
  try {
    const result = await db.query('SELECT * FROM quizzes');
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
});

// GET /api/quizzes/:id
router.get('/:id', async (req, res) => {
  try {
    const result = await db.query('SELECT * FROM quizzes WHERE id = $1', [req.params.id]);
    if (result.rowCount === 0) return res.status(404).json({ message: 'Quiz not found' });
    res.json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
});

// POST /api/quizzes/:id/submit
router.post('/:id/submit', async (req, res) => {
  const quizId = parseInt(req.params.id);
  const userAnswers = req.body.answers; 

  try {
    const result = await db.query('SELECT * FROM quizzes WHERE id = $1', [quizId]);
    if (result.rowCount === 0) return res.status(404).json({ message: 'Quiz not found' });

    const quiz = result.rows[0];
    // questions are stored as JSONB, so pg parses them automatically
    const questions = quiz.questions;

    let score = 0;
    let results = [];

    questions.forEach(q => {
      const ua = userAnswers[q.id];
      const isCorrect = ua === q.correctAnswer;
      if (isCorrect) score++;
      results.push({
        questionId: q.id,
        correct: isCorrect,
        correctAnswer: q.correctAnswer
      });
    });

    res.json({
      score,
      total: questions.length,
      results
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;
