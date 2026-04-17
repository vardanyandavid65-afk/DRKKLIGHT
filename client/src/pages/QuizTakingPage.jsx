import React, { useEffect, useState, useCallback, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { toast } from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import { Check, X, ArrowLeft, ArrowRight } from 'lucide-react';
import confetti from 'canvas-confetti';
import { useAuth } from '../context/AuthContext';

const QuizTakingPage = () => {
  const { t, i18n } = useTranslation();
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [quiz, setQuiz] = useState(null);
  const [answers, setAnswers] = useState({});
  const [currentIndex, setCurrentIndex] = useState(0);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [reviewMode, setReviewMode] = useState(false);
  const advanceTimer = useRef(null);

  useEffect(() => {
    axios.get(`${import.meta.env.VITE_API_URL}/api/quizzes/${id}`)
      .then((res) => {
        setQuiz(res.data);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [id, i18n.resolvedLanguage]);

  useEffect(() => () => {
    if (advanceTimer.current) clearTimeout(advanceTimer.current);
  }, []);

  const total = quiz?.questions?.length || 0;
  const currentQuestion = quiz?.questions?.[currentIndex];
  const isLast = currentIndex === total - 1;
  const currentAnswer = currentQuestion ? answers[currentQuestion.id] : undefined;

  const goNext = useCallback(() => {
    setCurrentIndex((i) => Math.min(i + 1, total - 1));
  }, [total]);

  const goPrev = useCallback(() => {
    setCurrentIndex((i) => Math.max(i - 1, 0));
  }, []);

  const handleSubmit = useCallback(async (finalAnswers) => {
    setSubmitting(true);
    try {
      const res = await axios.post(
        `${import.meta.env.VITE_API_URL}/api/quizzes/${id}/submit`,
        { answers: finalAnswers || answers, userId: user?.id }
      );
      setResult(res.data);
      // Confetti on completion
      confetti({ particleCount: 120, spread: 70, origin: { y: 0.4 } });
      if (res.data.score === res.data.total) {
        setTimeout(() => confetti({ particleCount: 100, spread: 100, origin: { y: 0.3, x: 0.2 } }), 250);
        setTimeout(() => confetti({ particleCount: 100, spread: 100, origin: { y: 0.3, x: 0.8 } }), 500);
      }
    } catch (error) {
      console.error(error);
      toast.error(t('failed_to_submit_quiz'));
    } finally {
      setSubmitting(false);
    }
  }, [id, answers, t]);

  const handleOptionChange = (questionId, optionIndex) => {
    const updated = { ...answers, [questionId]: optionIndex };
    setAnswers(updated);

    if (advanceTimer.current) clearTimeout(advanceTimer.current);
    advanceTimer.current = setTimeout(() => {
      if (currentIndex < total - 1) {
        setCurrentIndex((i) => i + 1);
      } else {
        handleSubmit(updated);
      }
    }, 320);
  };

  const handleExit = () => {
    if (window.confirm(t('quiz_exit_confirm'))) {
      navigate('/quizzes');
    }
  };

  // Keyboard shortcuts
  useEffect(() => {
    if (result || !currentQuestion) return;
    const onKey = (e) => {
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (isLast) handleSubmit(); else goNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goPrev();
      } else if (/^[1-9]$/.test(e.key)) {
        const idx = parseInt(e.key, 10) - 1;
        if (idx < currentQuestion.options.length) {
          handleOptionChange(currentQuestion.id, idx);
        }
      } else if (e.key === 'Escape') {
        handleExit();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentQuestion, isLast, result, currentIndex]);

  if (loading) {
    return (
      <div className="quiz-fullscreen quiz-center">
        <div className="quiz-spinner" />
      </div>
    );
  }
  if (!quiz) {
    return (
      <div className="quiz-fullscreen quiz-center">
        <div>{t('quiz_not_found')}</div>
      </div>
    );
  }

  // Results view
  if (result) {
    const pct = Math.round((result.score / result.total) * 100);
    const perfect = result.score === result.total;

    if (reviewMode) {
      return (
        <div className="quiz-fullscreen">
          <div className="quiz-topbar">
            <button className="quiz-icon-btn" onClick={() => setReviewMode(false)} aria-label={t('back_aria')}>
              <ArrowLeft size={18} strokeWidth={2.2} aria-hidden />
            </button>
            <div className="quiz-topbar-title">{t('review_answers')}</div>
            <div style={{ width: 40 }} />
          </div>
          <div className="quiz-review-body">
            {quiz.questions.map((q, idx) => {
              const picked = answers[q.id];
              const resultEntry = result.results?.find((r) => r.questionId === q.id);
              const correct = resultEntry?.correctAnswer;
              return (
                <div key={q.id} className="quiz-review-card">
                  <div className="quiz-review-num">{t('question')} {idx + 1}</div>
                  <div className="quiz-review-q">{q.text}</div>
                  <div className="quiz-review-options">
                    {q.options.map((opt, i) => {
                      const isPicked = picked === i;
                      const isCorrect = correct !== undefined && correct === i;
                      const cls = [
                        'choice-card',
                        'choice-card--static',
                        isCorrect ? 'choice-card--correct' : '',
                        isPicked && !isCorrect ? 'choice-card--wrong' : '',
                      ].join(' ');
                      return (
                        <div key={i} className={cls}>
                          <div className="choice-card__label">{opt}</div>
                          <div className="choice-card__radio">
                            {isCorrect ? <Check size={16} strokeWidth={3} aria-hidden /> : isPicked ? <X size={16} strokeWidth={3} aria-hidden /> : null}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      );
    }

    return (
      <div className="quiz-fullscreen quiz-center">
        <div className="quiz-result">
          <div className={`quiz-result-ring ${perfect ? 'quiz-result-ring--perfect' : ''}`}>
            <svg viewBox="0 0 120 120" width="200" height="200">
              <circle cx="60" cy="60" r="52" fill="none" stroke="var(--border-color)" strokeWidth="8" />
              <circle
                cx="60"
                cy="60"
                r="52"
                fill="none"
                stroke="var(--primary-color)"
                strokeWidth="8"
                strokeLinecap="round"
                strokeDasharray={`${(pct / 100) * 326.7} 326.7`}
                transform="rotate(-90 60 60)"
                style={{ transition: 'stroke-dasharray 1s cubic-bezier(0.16, 1, 0.3, 1)' }}
              />
            </svg>
            <div className="quiz-result-score">
              <div className="quiz-result-num">{result.score}<span>/{result.total}</span></div>
              <div className="quiz-result-pct">{pct}%</div>
            </div>
          </div>
          <h2 className="quiz-result-title">{perfect ? t('perfect_score') : t('good_effort')}</h2>
          <div className="quiz-result-actions">
            <button className="btn btn-outline" onClick={() => setReviewMode(true)}>{t('review_answers')}</button>
            <button className="btn btn-primary" onClick={() => navigate('/quizzes')}>{t('back_to_quizzes')}</button>
          </div>
        </div>
      </div>
    );
  }

  // Quiz taking view
  const answeredCount = Object.keys(answers).length;
  const progress = total > 0 ? ((currentIndex + 1) / total) * 100 : 0;

  return (
    <div className="quiz-fullscreen">
      {/* Top bar */}
      <div className="quiz-topbar">
        <button className="quiz-icon-btn" onClick={handleExit} aria-label={t('exit_aria')}>
          <X size={18} strokeWidth={2.2} aria-hidden />
        </button>
        <div className="quiz-progress">
          <div className="quiz-progress-bar" style={{ width: `${progress}%` }} />
        </div>
        <div className="quiz-counter">{currentIndex + 1} / {total}</div>
      </div>

      {/* Question area */}
      <div className="quiz-body">
        <div className="quiz-question-wrap" key={currentIndex}>
          <div className="quiz-question-label">{t('question')} {currentIndex + 1}</div>
          <h1 className="quiz-question-text">{currentQuestion.text}</h1>
          <div className="quiz-choices">
            {currentQuestion.options.map((option, optIdx) => {
              const selected = currentAnswer === optIdx;
              return (
                <button
                  key={optIdx}
                  type="button"
                  className={`choice-card ${selected ? 'choice-card--selected' : ''}`}
                  onClick={() => handleOptionChange(currentQuestion.id, optIdx)}
                  style={{ animationDelay: `${80 + optIdx * 50}ms` }}
                >
                  <div className="choice-card__label">
                    <span className="choice-card__key">{optIdx + 1}</span>
                    {option}
                  </div>
                  <div className="choice-card__radio">
                    <div className="choice-card__radio-dot" />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom nav */}
      <div className="quiz-bottombar">
        <button
          className="btn btn-outline"
          onClick={goPrev}
          disabled={currentIndex === 0}
          style={{ opacity: currentIndex === 0 ? 0.4 : 1, display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}
        >
          <ArrowLeft size={16} strokeWidth={2.2} aria-hidden /> {t('previous')}
        </button>
        <div className="quiz-bottombar-hint">{answeredCount} / {total} {t('answered')}</div>
        {isLast ? (
          <button
            className="btn btn-primary"
            onClick={() => handleSubmit()}
            disabled={submitting}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}
          >
            {submitting ? '...' : (
              <>
                {t('submit_quiz')} <Check size={16} strokeWidth={2.6} aria-hidden />
              </>
            )}
          </button>
        ) : (
          <button className="btn btn-primary" onClick={goNext} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}>
            {t('next')} <ArrowRight size={16} strokeWidth={2.2} aria-hidden />
          </button>
        )}
      </div>
    </div>
  );
};

export default QuizTakingPage;
