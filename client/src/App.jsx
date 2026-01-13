import React from 'react';
import { Routes, Route, Link } from 'react-router-dom';
import Layout from './components/Layout';
import PlaygroundPage from './pages/PlaygroundPage';
import QuizzesPage from './pages/QuizzesPage';
import QuizTakingPage from './pages/QuizTakingPage';
import ArticlesPage from './pages/ArticlesPage';
import ArticleReaderPage from './pages/ArticleReaderPage';
import LoginPage from './pages/LoginPage';
import ChallengesPage from './pages/ChallengesPage';
import ChallengeTakingPage from './pages/ChallengeTakingPage';

// Minimalistic Home Page
const HomePage = () => (
  <div style={{ textAlign: 'center', marginTop: '4rem', maxWidth: '800px', margin: '6rem auto' }}>
    <div style={{ marginBottom: '1rem', display: 'inline-block', padding: '0.25rem 1rem', borderRadius: '50px', backgroundColor: 'var(--bg-secondary)', color: 'var(--primary-color)', fontSize: '0.875rem', fontWeight: 600 }}>
      🚀 Master Programming Today
    </div>
    <h2 style={{ fontSize: '3.5rem', fontWeight: 800, lineHeight: 1.1, marginBottom: '1.5rem', letterSpacing: '-0.025em' }}>
      Learn by Doing.<br/>
      <span style={{ color: 'var(--text-secondary)' }}>Build the Future.</span>
    </h2>
    <p style={{ fontSize: '1.25rem', color: 'var(--text-secondary)', marginBottom: '3rem', maxWidth: '600px', margin: '0 auto 3rem auto' }}>
      An interactive platform to practice coding, solve challenges, and master algorithms with real-time feedback.
    </p>
    <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center' }}>
        <Link to="/playground" className="btn btn-primary" style={{ padding: '0.75rem 2rem', fontSize: '1.1rem' }}>Start Coding Now</Link>
        <Link to="/quizzes" className="btn btn-outline" style={{ padding: '0.75rem 2rem', fontSize: '1.1rem' }}>Explore Quizzes</Link>
    </div>
  </div>
);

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
        <Route path="login" element={<LoginPage />} />
      </Route>
    </Routes>
  );
}

export default App;
