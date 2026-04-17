import React, { useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';
import {
  Star,
  Zap,
  Flame,
  ArrowRight,
  Code2,
  HelpCircle,
  BookOpen,
  Braces,
  Sparkles,
} from 'lucide-react';

const API_URL = import.meta.env.VITE_API_URL || '';

const safeGet = (url, params) =>
  axios
    .get(`${API_URL}${url}`, params ? { params } : undefined)
    .then((r) => (Array.isArray(r.data) ? r.data : []))
    .catch(() => []);

const HomePage = () => {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const [challenges, setChallenges] = useState([]);
  const [quizzes, setQuizzes] = useState([]);
  const [articles, setArticles] = useState([]);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      safeGet('/api/challenges', user ? { userId: user.id } : null),
      safeGet('/api/quizzes'),
      safeGet('/api/articles'),
    ]).then(([c, q, a]) => {
      if (cancelled) return;
      setChallenges(c);
      setQuizzes(q);
      setArticles(a);
    });
    return () => {
      cancelled = true;
    };
  }, [user, i18n.resolvedLanguage]);

  const completedCount = useMemo(
    () => challenges.filter((c) => c.completed).length,
    [challenges]
  );
  const nextChallenge = useMemo(
    () => challenges.find((c) => !c.completed) || challenges[0] || null,
    [challenges]
  );
  const latestArticle = useMemo(
    () => (articles.length ? articles[articles.length - 1] : null),
    [articles]
  );
  const latestQuiz = quizzes[0] || null;

  const greetName = user?.full_name?.trim() || (user?.email ? user.email.split('@')[0] : '');
  const totalChallenges = challenges.length;
  const progressPct = totalChallenges
    ? Math.round((completedCount / totalChallenges) * 100)
    : 0;

  const continueTo = nextChallenge
    ? `/challenges/${nextChallenge.id}`
    : latestArticle
    ? `/articles/${latestArticle.id}`
    : '/challenges';
  const continueTitle = nextChallenge
    ? nextChallenge.title
    : latestArticle
    ? latestArticle.title
    : t('hub_start_first');

  return (
    <div className="home-hub fade-in">
      {user ? (
        <div className="hub-welcome">
          <div className="hub-welcome__intro">
            <h1 className="hub-welcome__greet">
              {t('home_hi_user', { name: greetName })}
            </h1>
            <p className="hub-welcome__sub">{t('home_welcome_sub')}</p>
          </div>
          <div className="hub-welcome__stats">
            <div className="hub-stat">
              <span className="hub-stat__icon" style={{ background: 'rgba(234, 179, 8, 0.12)', color: '#eab308' }} aria-hidden><Star size={20} strokeWidth={2} fill="currentColor" /></span>
              <div>
                <div className="hub-stat__value">{user.level ?? 1}</div>
                <div className="hub-stat__label">{t('level')}</div>
              </div>
            </div>
            <div className="hub-stat">
              <span className="hub-stat__icon" style={{ background: 'rgba(99, 102, 241, 0.12)', color: '#6366f1' }} aria-hidden><Zap size={20} strokeWidth={2} fill="currentColor" /></span>
              <div>
                <div className="hub-stat__value">{user.xp ?? 0}</div>
                <div className="hub-stat__label">{t('xp')}</div>
              </div>
            </div>
            <div className="hub-stat">
              <span className="hub-stat__icon" style={{ background: 'rgba(249, 115, 22, 0.12)', color: '#f97316' }} aria-hidden><Flame size={20} strokeWidth={2} fill="currentColor" /></span>
              <div>
                <div className="hub-stat__value">{user.streak_days ?? 0}</div>
                <div className="hub-stat__label">{t('current_streak')}</div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="hub-welcome hub-welcome--guest">
          <div className="hub-welcome__intro">
            <h1 className="hub-welcome__greet">{t('home_guest_title')}</h1>
            <p className="hub-welcome__sub">{t('home_guest_sub')}</p>
          </div>
          <Link to="/login" className="btn btn-primary">
            {t('login')}
          </Link>
        </div>
      )}

      <div className="hub-grid">
        <Link to={continueTo} className="hub-tile hub-tile--accent">
          <div className="hub-tile__top">
            <span className="hub-tile__icon" aria-hidden><ArrowRight size={22} strokeWidth={2.2} /></span>
            <span className="hub-tile__kicker">{t('hub_continue')}</span>
          </div>
          <div className="hub-tile__title">{continueTitle}</div>
          <div className="hub-tile__meta">
            {nextChallenge ? t('hub_continue_action') : t('hub_browse_articles')}
          </div>
        </Link>

        <Link to="/challenges" className="hub-tile">
          <div className="hub-tile__top">
            <span className="hub-tile__icon" aria-hidden><Code2 size={22} strokeWidth={2.2} /></span>
            <span className="hub-tile__kicker">{t('challenges')}</span>
          </div>
          <div className="hub-tile__big">
            {completedCount}
            <span className="hub-tile__big-sub">/{totalChallenges || 0}</span>
          </div>
          <div className="hub-progress" aria-hidden>
            <div
              className="hub-progress__bar"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <div className="hub-tile__meta">{t('hub_solve_next')}</div>
        </Link>

        <Link to="/quizzes" className="hub-tile">
          <div className="hub-tile__top">
            <span className="hub-tile__icon" aria-hidden><HelpCircle size={22} strokeWidth={2.2} /></span>
            <span className="hub-tile__kicker">{t('quizzes')}</span>
          </div>
          <div className="hub-tile__big">{quizzes.length}</div>
          <div className="hub-tile__meta">
            {latestQuiz ? latestQuiz.title : t('hub_take_one')}
          </div>
        </Link>

        <Link to="/articles" className="hub-tile">
          <div className="hub-tile__top">
            <span className="hub-tile__icon" aria-hidden><BookOpen size={22} strokeWidth={2.2} /></span>
            <span className="hub-tile__kicker">{t('articles')}</span>
          </div>
          <div className="hub-tile__title">
            {latestArticle ? latestArticle.title : t('hub_take_one')}
          </div>
          <div className="hub-tile__meta">
            {t('hub_articles_count', { count: articles.length })}
          </div>
        </Link>

        <Link to="/playground" className="hub-tile">
          <div className="hub-tile__top">
            <span className="hub-tile__icon" aria-hidden><Braces size={22} strokeWidth={2.2} /></span>
            <span className="hub-tile__kicker">{t('playground')}</span>
          </div>
          <div className="hub-tile__title">{t('hub_playground_title')}</div>
          <div className="hub-tile__meta">{t('hub_playground_meta')}</div>
        </Link>

        <div className="hub-tile hub-tile--ai">
          <div className="hub-tile__top">
            <span
              className="hub-tile__icon hub-tile__icon--ai"
              aria-hidden
            >
              <Sparkles size={22} strokeWidth={2.2} />
            </span>
            <span className="hub-tile__kicker">{t('ai_chat')}</span>
          </div>
          <div className="hub-tile__title">{t('home_try_ai_title')}</div>
          <div className="ai-chips">
            <Link to="/ai-chat" className="ai-chip">
              {t('ai_suggestion_1')}
            </Link>
            <Link to="/ai-chat" className="ai-chip">
              {t('ai_suggestion_3')}
            </Link>
            <Link to="/ai-chat" className="ai-chip">
              {t('ai_suggestion_2')}
            </Link>
          </div>
          <Link to={user ? '/ai-chat' : '/login'} className="hub-tile__cta">
            {user ? t('home_open_full_chat') : t('home_ai_login_prompt')}
          </Link>
        </div>
      </div>
    </div>
  );
};

export default HomePage;
