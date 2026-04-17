import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, ChevronRight, HelpCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import ViewToggle, { useViewMode } from '../components/ViewToggle';

const cardBase = {
  textDecoration: 'none',
  color: 'inherit',
  backgroundColor: 'var(--card-bg)',
  border: '1px solid var(--border-color)',
  borderRadius: '16px',
  transition: 'transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease',
};

const hoverIn = (e) => {
  e.currentTarget.style.transform = 'translateY(-3px)';
  e.currentTarget.style.boxShadow = '0 12px 24px -12px rgba(0,0,0,0.18)';
  e.currentTarget.style.borderColor = 'color-mix(in srgb, var(--text-color) 18%, transparent)';
};
const hoverOut = (e) => {
  e.currentTarget.style.transform = 'translateY(0)';
  e.currentTarget.style.boxShadow = 'none';
  e.currentTarget.style.borderColor = 'var(--border-color)';
};

const hoverInRow = (e) => {
  e.currentTarget.style.borderColor = 'color-mix(in srgb, var(--text-color) 18%, transparent)';
  e.currentTarget.style.backgroundColor = 'color-mix(in srgb, var(--text-color) 3%, var(--card-bg))';
};
const hoverOutRow = (e) => {
  e.currentTarget.style.borderColor = 'var(--border-color)';
  e.currentTarget.style.backgroundColor = 'var(--card-bg)';
};

const QuizzesPage = () => {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const [quizzes, setQuizzes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useViewMode('quizzes');

  useEffect(() => {
    axios.get(`${import.meta.env.VITE_API_URL}/api/quizzes`, {
      params: user ? { userId: user.id } : {}
    })
      .then((res) => {
        setQuizzes(res.data);
        setLoading(false);
      })
      .catch((err) => {
        console.error(err);
        setLoading(false);
      });
  }, [i18n.resolvedLanguage, user]);

  if (loading) return <div className="text-center text-sec" style={{ marginTop: '2rem' }}>{t('loading_quizzes')}</div>;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem', maxWidth: '1200px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
        <h2 style={{ margin: 0, fontSize: '2.25rem', fontWeight: 700, letterSpacing: '-0.02em' }}>{t('available_quizzes')}</h2>
        <ViewToggle mode={viewMode} onChange={setViewMode} />
      </div>

      {quizzes.length === 0 ? (
        <div style={{ padding: '4rem 2rem', textAlign: 'center', color: 'var(--text-secondary)', border: '1px dashed var(--border-color)', borderRadius: '16px' }}>
          {t('no_quizzes_found')}
        </div>
      ) : viewMode === 'grid' ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '1.25rem' }}>
          {quizzes.map((quiz) => (
            <Link
              key={quiz.id}
              to={`/quizzes/${quiz.id}`}
              style={{
                ...cardBase, display: 'flex', flexDirection: 'column', padding: '1.5rem', gap: '0.75rem',
                ...(quiz.best_score != null ? { borderColor: '#22c55e50', backgroundColor: 'color-mix(in srgb, #22c55e 5%, var(--card-bg))' } : {})
              }}
              onMouseEnter={hoverIn}
              onMouseLeave={hoverOut}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                <span className="badge" style={{ alignSelf: 'flex-start' }}>{quiz.language}</span>
                {quiz.best_score != null && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', color: '#22c55e', fontWeight: 600, fontSize: '0.82rem' }}>
                    <CheckCircle2 size={14} strokeWidth={2.2} aria-hidden /> {quiz.best_score}/{quiz.best_total}
                  </span>
                )}
              </div>
              <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 600, letterSpacing: '-0.01em' }}>{quiz.title}</h3>
              <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '0.9rem', lineHeight: 1.55, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                {quiz.description}
              </p>
            </Link>
          ))}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
          {quizzes.map((quiz) => (
            <Link
              key={quiz.id}
              to={`/quizzes/${quiz.id}`}
              style={{
                ...cardBase, display: 'flex', alignItems: 'center', gap: '1rem', padding: '0.85rem 1rem',
                ...(quiz.best_score != null ? { borderColor: '#22c55e50', backgroundColor: 'color-mix(in srgb, #22c55e 5%, var(--card-bg))' } : {})
              }}
              onMouseEnter={hoverInRow}
              onMouseLeave={hoverOutRow}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: '36px', height: '36px', borderRadius: '10px', backgroundColor: quiz.best_score != null ? '#22c55e18' : 'color-mix(in srgb, var(--primary-color) 12%, transparent)', color: quiz.best_score != null ? '#22c55e' : 'var(--primary-color)', flexShrink: 0 }}>
                {quiz.best_score != null ? <CheckCircle2 size={18} strokeWidth={2} aria-hidden /> : <HelpCircle size={18} strokeWidth={2} aria-hidden />}
              </span>
              <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0, flex: 1 }}>
                <span style={{ fontSize: '0.98rem', fontWeight: 600, letterSpacing: '-0.01em', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{quiz.title}</span>
                <span style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{quiz.description}</span>
              </div>
              <span className="badge" style={{ flexShrink: 0 }}>{quiz.language}</span>
              <ChevronRight size={16} strokeWidth={2} aria-hidden style={{ color: 'var(--text-secondary)', flexShrink: 0 }} />
            </Link>
          ))}
        </div>
      )}
    </div>
  );
};

export default QuizzesPage;
