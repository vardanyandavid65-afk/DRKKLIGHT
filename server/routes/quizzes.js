const express = require('express');
const router = express.Router();
const db = require('../db');

const getLocalizedQuestions = (quiz, lang) => {
  const questionsByColumn =
    quiz[`questions_${lang}`] || quiz.questions_en || quiz.questions || [];

  return (questionsByColumn || []).map((question) => {
    if (!question || typeof question !== 'object') return question;

    const text = question[`text_${lang}`] || question.text_en || question.text;
    const options =
      question[`options_${lang}`] || question.options_en || question.options;
    const explanation =
      question[`explanation_${lang}`] ||
      question.explanation_en ||
      question.explanation;

    return {
      ...question,
      text,
      options: options || question.options || [],
      explanation,
    };
  });
};

// GET /api/quizzes
router.get('/', async (req, res) => {
  try {
    const lang = req.lang || 'en';
    const userId = req.query.userId ? parseInt(req.query.userId) : null;
    const query = `
      SELECT q.id,
             q.language,
             COALESCE(q.title_${lang}, q.title_en, q.title) AS title,
             COALESCE(q.description_${lang}, q.description_en, q.description) AS description,
             CASE WHEN $1::int IS NULL THEN NULL
                  ELSE (SELECT qr.score FROM quiz_results qr WHERE qr.user_id = $1 AND qr.quiz_id = q.id ORDER BY qr.score DESC LIMIT 1)
             END AS best_score,
             CASE WHEN $1::int IS NULL THEN NULL
                  ELSE (SELECT qr.total FROM quiz_results qr WHERE qr.user_id = $1 AND qr.quiz_id = q.id ORDER BY qr.score DESC LIMIT 1)
             END AS best_total
      FROM quizzes q
      ORDER BY q.id ASC
    `;
    const result = await db.query(query, [userId]);
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: req.t('server_error') });
  }
});

// GET /api/quizzes/:id
router.get('/:id', async (req, res) => {
  try {
    const lang = req.lang || 'en';
    const query = `
      SELECT id,
             language,
             questions,
             questions_en,
             questions_hy,
             COALESCE(title_${lang}, title_en, title) AS title,
             COALESCE(description_${lang}, description_en, description) AS description
      FROM quizzes
      WHERE id = $1
    `;
    const result = await db.query(query, [req.params.id]);
    if (result.rowCount === 0) {
      return res.status(404).json({ message: req.t('quiz_not_found') });
    }

    const quiz = result.rows[0];
    res.json({
      id: quiz.id,
      language: quiz.language,
      title: quiz.title,
      description: quiz.description,
      questions: getLocalizedQuestions(quiz, lang),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: req.t('server_error') });
  }
});

// POST /api/quizzes/:id/submit
router.post('/:id/submit', async (req, res) => {
  const quizId = parseInt(req.params.id);
  const userAnswers = req.body.answers; 

  try {
    const result = await db.query('SELECT * FROM quizzes WHERE id = $1', [quizId]);
    if (result.rowCount === 0) return res.status(404).json({ message: req.t('quiz_not_found') });

    const quiz = result.rows[0];
    const questions = quiz.questions_en || quiz.questions || [];

    let score = 0;
    let results = [];

    questions.forEach(q => {
      const ua = userAnswers[q.id];
      const options = q.options || [];

      // correctAnswer can be stored as an index (number) or as the option value (string).
      // Normalize to an index so we can compare against the client's selected index.
      let correctIndex;
      if (typeof q.correctAnswer === 'number') {
        correctIndex = q.correctAnswer;
      } else {
        correctIndex = options.indexOf(q.correctAnswer);
      }

      const isCorrect = ua === correctIndex;
      if (isCorrect) score++;
      results.push({
        questionId: q.id,
        correct: isCorrect,
        correctAnswer: correctIndex
      });
    });

    // Persist result if userId provided
    const userId = req.body.userId ? parseInt(req.body.userId) : null;
    if (userId) {
      await db.query(
        'INSERT INTO quiz_results (user_id, quiz_id, score, total) VALUES ($1, $2, $3, $4)',
        [userId, quizId, score, questions.length]
      );
    }

    res.json({
      score,
      total: questions.length,
      results
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: req.t('server_error') });
  }
});

module.exports = router;
