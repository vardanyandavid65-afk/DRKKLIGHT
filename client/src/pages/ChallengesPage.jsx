import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';

const ChallengesPage = () => {
  const [challenges, setChallenges] = useState([]);
  const { t, i18n } = useTranslation();
  const { user } = useAuth();

  useEffect(() => {
    axios.get(`${import.meta.env.VITE_API_URL}/api/challenges`, {
      params: user ? { userId: user.id } : {}
    })
      .then((res) => setChallenges(res.data))
      .catch((err) => console.error(err));
  }, [i18n.resolvedLanguage, user]);

  return (
    <div className="fade-in">
      <h2 className="gradient-text" style={{ fontSize: '2.5rem', marginBottom: '1rem' }}>{t('challenges_title')}</h2>
      <p style={{ color: 'var(--text-secondary)', marginBottom: '2rem' }}>{t('challenges_subtitle')}</p>

      <div style={{ display: 'grid', gap: '1.5rem', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))' }}>
        {challenges.map((c) => (
          <div key={c.id} className="card" style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start' }}>
              <span
                style={{
                  backgroundColor: c.difficulty === 'easy' ? '#10b98120' : '#f59e0b20',
                  color: c.difficulty === 'easy' ? '#10b981' : '#f59e0b',
                  padding: '0.2rem 0.6rem',
                  borderRadius: '12px',
                  fontSize: '0.8rem',
                  fontWeight: 600
                }}
              >
                {t(`difficulty_${c.difficulty}`)}
              </span>
              <span style={{ fontSize: '0.9rem', color: 'var(--primary-color)', fontWeight: 600 }}>+{c.xp_reward} {t('xp')}</span>
            </div>
            <h3 style={{ margin: 0 }}>{c.title}</h3>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', flex: 1 }}>
              {(c.description || '').split('\n\n')[0].replace(/`/g, '')}
            </p>
            {c.completed && (
              <div style={{ color: '#22c55e', fontWeight: 600, fontSize: '0.9rem' }}>
                {t('challenge_completed')}
              </div>
            )}
            <Link to={`/challenges/${c.id}`} className="btn btn-primary" style={{ textAlign: 'center' }}>
              {c.completed ? t('review_challenge') : t('start_challenge')}
            </Link>
          </div>
        ))}
      </div>
    </div>
  );
};

export default ChallengesPage;
