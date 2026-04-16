import React from 'react';
import { Routes, Route } from 'react-router-dom';
import Layout from './components/Layout';
import HomePage from './pages/HomePage';
import PlaygroundPage from './pages/PlaygroundPage';
import QuizzesPage from './pages/QuizzesPage';
import QuizTakingPage from './pages/QuizTakingPage';
import ArticlesPage from './pages/ArticlesPage';
import ArticleReaderPage from './pages/ArticleReaderPage';
import LoginPage from './pages/LoginPage';
import ChallengesPage from './pages/ChallengesPage';
import ChallengeTakingPage from './pages/ChallengeTakingPage';
import AiChatPage from './pages/AiChatPage';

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
