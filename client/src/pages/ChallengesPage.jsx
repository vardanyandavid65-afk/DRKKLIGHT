import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, ChevronRight, Code2, Zap } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import ViewToggle, { useViewMode } from '../components/ViewToggle';

const DIFFICULTY_COLORS = {
  easy: '#10b981',
  medium: '#f59e0b',
  hard: '#ef4444',
};
const diffColor = (d) => DIFFICULTY_COLORS[d] || '#6b7280';

const DifficultyChip = ({ difficulty, t }) => (
  <span
    style={{
      backgroundColor: `${diffColor(difficulty)}20`,
      color: diffColor(difficulty),
      padding: '0.2rem 0.6rem',
      borderRadius: '12px',
      fontSize: '0.75rem',
      fontWeight: 600,
      letterSpacing: '0.02em',
    }}
  >
    {t(`difficulty_${difficulty}`)}
  </span>
);

const cardBase = {
  textDecoration: 'none',
  color: 'inherit',
  backgroundColor: 'var(--card-bg)',
  border: '1px solid var(--border-color)',
  borderRadius: '16px',
  transition: 'transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease, background-color 0.18s ease',
  position: 'relative',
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

const shortDescription = (desc) => (desc || '').split('\n\n')[0].replace(/`/g, '');

const ChallengesPage = () => {
  const [challenges, setChallenges] = useState([]);
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const [viewMode, setViewMode] = useViewMode('challenges');

  useEffect(() => {
    axios.get(`${import.meta.env.VITE_API_URL}/api/challenges`, {
      params: user ? { userId: user.id } : {}
    })
      .then((res) => setChallenges(res.data))
      .catch((err) => console.error(err));
  }, [i18n.resolvedLanguage, user]);

  return (
    <div className="fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '2rem', maxWidth: '1200px' }}>
      <div>
        <h2 className="gradient-text" style={{ fontSize: '2.5rem', marginBottom: '0.6rem' }}>{t('challenges_title')}</h2>
        <p style={{ color: 'var(--text-secondary)', margin: 0 }}>{t('challenges_subtitle')}</p>
      </div>

      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <ViewToggle mode={viewMode} onChange={setViewMode} />
      </div>

      {challenges.length === 0 ? (
        <div style={{ padding: '4rem 2rem', textAlign: 'center', color: 'var(--text-secondary)', border: '1px dashed var(--border-color)', borderRadius: '16px' }}>
          {t('no_challenges_found')}
        </div>
      ) : viewMode === 'grid' ? (
        <div style={{ display: 'grid', gap: '1.25rem', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))' }}>
          {challenges.map((c) => (
            <Link
              key={c.id}
              to={`/challenges/${c.id}`}
              style={{
                ...cardBase,
                display: 'flex', flexDirection: 'column', padding: '1.5rem', gap: '0.85rem',
                ...(c.completed ? { borderColor: '#22c55e50', backgroundColor: 'color-mix(in srgb, #22c55e 5%, var(--card-bg))' } : {})
              }}
              onMouseEnter={hoverIn}
              onMouseLeave={hoverOut}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                <DifficultyChip difficulty={c.difficulty} t={t} />
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.82rem', color: 'var(--primary-color)', fontWeight: 600 }}>
                  <Zap size={13} strokeWidth={2.2} fill="currentColor" aria-hidden />
                  +{c.xp_reward}
                </span>
              </div>
              <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 600, letterSpacing: '-0.01em' }}>{c.title}</h3>
              <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '0.9rem', lineHeight: 1.55, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                {shortDescription(c.description)}
              </p>
              {c.completed && (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', color: '#22c55e', fontWeight: 600, fontSize: '0.82rem' }}>
                  <CheckCircle2 size={14} strokeWidth={2.2} aria-hidden /> {t('challenge_completed')}
                </span>
              )}
            </Link>
          ))}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
          {challenges.map((c) => (
            <Link
              key={c.id}
              to={`/challenges/${c.id}`}
              style={{
                ...cardBase, display: 'flex', alignItems: 'center', gap: '1rem', padding: '0.85rem 1rem',
                ...(c.completed ? { borderColor: '#22c55e50', backgroundColor: 'color-mix(in srgb, #22c55e 5%, var(--card-bg))' } : {})
              }}
              onMouseEnter={hoverInRow}
              onMouseLeave={hoverOutRow}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: '36px', height: '36px', borderRadius: '10px', backgroundColor: `${diffColor(c.difficulty)}18`, color: diffColor(c.difficulty), flexShrink: 0 }}>
                {c.completed ? <CheckCircle2 size={18} strokeWidth={2} aria-hidden /> : <Code2 size={18} strokeWidth={2} aria-hidden />}
              </span>
              <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0, flex: 1 }}>
                <span style={{ fontSize: '0.98rem', fontWeight: 600, letterSpacing: '-0.01em', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{c.title}</span>
                <span style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{shortDescription(c.description)}</span>
              </div>
              <DifficultyChip difficulty={c.difficulty} t={t} />
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.82rem', color: 'var(--primary-color)', fontWeight: 600, flexShrink: 0 }}>
                <Zap size={13} strokeWidth={2.2} fill="currentColor" aria-hidden />
                +{c.xp_reward}
              </span>
              <ChevronRight size={16} strokeWidth={2} aria-hidden style={{ color: 'var(--text-secondary)', flexShrink: 0 }} />
            </Link>
          ))}
        </div>
      )}
    </div>
  );
};

export default ChallengesPage;
