import React from 'react';
import { Routes, Route, Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Layout from './components/Layout';
import PlaygroundPage from './pages/PlaygroundPage';
import QuizzesPage from './pages/QuizzesPage';
import QuizTakingPage from './pages/QuizTakingPage';
import ArticlesPage from './pages/ArticlesPage';
import ArticleReaderPage from './pages/ArticleReaderPage';
import LoginPage from './pages/LoginPage';
import ChallengesPage from './pages/ChallengesPage';
import ChallengeTakingPage from './pages/ChallengeTakingPage';
import AiChatPage, { ChatView, getAuthToken } from './pages/AiChatPage';
import { useAuth } from './context/AuthContext';

const HomePage = () => {
  const { t } = useTranslation();
  const { user } = useAuth();
  const token = getAuthToken(user);

  return (
    <div style={{ maxWidth: '800px', margin: '4rem auto 6rem auto', padding: '0 1rem' }}>
      <div style={{ textAlign: 'center' }}>
        <div style={{ marginBottom: '1rem', display: 'inline-block', padding: '0.25rem 1rem', borderRadius: '50px', backgroundColor: 'var(--bg-secondary)', color: 'var(--primary-color)', fontSize: '0.875rem', fontWeight: 600 }}>
          {t('home_badge')}
        </div>
        <h2 style={{ fontSize: '3.5rem', fontWeight: 800, lineHeight: 1.1, marginBottom: '1.5rem', letterSpacing: '-0.025em' }}>
          {t('home_headline_line1')}<br />
          <span style={{ color: 'var(--text-secondary)' }}>{t('home_headline_line2')}</span>
        </h2>
        <p style={{ fontSize: '1.25rem', color: 'var(--text-secondary)', marginBottom: '2.5rem', maxWidth: '600px', margin: '0 auto 2.5rem auto' }}>
          {t('home_subtitle')}
        </p>
        <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center', marginBottom: '3.5rem' }}>
          <Link to="/playground" className="btn btn-primary" style={{ padding: '0.75rem 2rem', fontSize: '1.1rem' }}>{t('start_coding_now')}</Link>
          <Link to="/quizzes" className="btn btn-outline" style={{ padding: '0.75rem 2rem', fontSize: '1.1rem' }}>{t('explore_quizzes')}</Link>
        </div>
      </div>

      {/* Embedded AI chat card */}
      <div
        style={{
          border: '1px solid var(--border-color)',
          borderRadius: '18px',
          backgroundColor: 'var(--card-bg)',
          padding: '1.25rem 1.25rem 1rem 1.25rem',
          boxShadow: '0 8px 32px rgba(0, 0, 0, 0.06)',
          display: 'flex',
          flexDirection: 'column',
          height: '520px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', paddingBottom: '1rem', borderBottom: '1px solid var(--border-color)', marginBottom: '0.25rem' }}>
          <div
            style={{
              width: '40px',
              height: '40px',
              borderRadius: '12px',
              background: 'linear-gradient(135deg, var(--primary-color), #8d5cf6)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#ffffff',
              fontSize: '1.2rem',
              fontWeight: 700,
              boxShadow: '0 4px 12px rgba(99, 102, 241, 0.25)',
              flexShrink: 0,
            }}
          >
            ✦
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700 }}>{t('home_try_ai_title')}</h3>
            <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-secondary)' }}>{t('home_try_ai_subtitle')}</p>
          </div>
          {user && (
            <Link to="/ai-chat" style={{ fontSize: '0.85rem', color: 'var(--primary-color)', textDecoration: 'none', fontWeight: 600, flexShrink: 0 }}>
              {t('home_open_full_chat')}
            </Link>
          )}
        </div>

        {user ? (
          <ChatView
            token={token}
            conversationId={null}
            initialMessages={[]}
            onConversationResolved={() => {}}
          />
        ) : (
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: '2rem 1rem' }}>
            <p style={{ color: 'var(--text-secondary)', fontSize: '1rem', marginBottom: '1.25rem' }}>
              {t('home_ai_login_prompt')}
            </p>
            <Link to="/login" className="btn btn-primary" style={{ padding: '0.65rem 1.75rem' }}>
              {t('ai_go_to_login')}
            </Link>
          </div>
        )}
      </div>
    </div>
  );
};

function App() {
  return (
    <Routes>
      <Route path="/" element={<Layout />}>
        <Route index element={<HomePage />} />
        <Route path="playground" element={<PlaygroundPage />} />
        <Route path="quizzes" element={<QuizzesPage />} />
        <Route path="quizzes/:id" element={<QuizTakingPage />} />
        <Route path="challenges" element={<ChallengesPage />} />
        <Route path="challenges/:id" element={<ChallengeTakingPage />} />
        <Route path="articles" element={<ArticlesPage />} />
        <Route path="articles/:id" element={<ArticleReaderPage />} />
        <Route path="ai-chat" element={<AiChatPage />} />
        <Route path="login" element={<LoginPage />} />
      </Route>
    </Routes>
  );
}

export default App;
