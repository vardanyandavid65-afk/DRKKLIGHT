import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import { useTranslation } from 'react-i18next';

const QuizzesPage = () => {
  const { t, i18n } = useTranslation();
  const [quizzes, setQuizzes] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    axios.get(`${import.meta.env.VITE_API_URL}/api/quizzes`)
      .then((res) => {
        setQuizzes(res.data);
        setLoading(false);
      })
      .catch((err) => {
        console.error(err);
        setLoading(false);
      });
  }, [i18n.resolvedLanguage]);

  if (loading) return <div className="text-center text-sec" style={{ marginTop: '2rem' }}>{t('loading_quizzes')}</div>;

  return (
    <div>
      <div className="flex-between mb-4">
        <h2>{t('available_quizzes')}</h2>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '1.5rem' }}>
        {quizzes.map((quiz) => (
          <div key={quiz.id} className="card" style={{ display: 'flex', flexDirection: 'column' }}>
            <h3 style={{ fontSize: '1.25rem', marginBottom: '0.5rem' }}>{quiz.title}</h3>
            <p className="text-sec" style={{ flex: 1, marginBottom: '1.5rem', fontSize: '0.95rem' }}>{quiz.description}</p>
            <div className="flex-between">
              <span className="badge">{quiz.language}</span>
              <Link to={`/quizzes/${quiz.id}`} className="btn btn-primary" style={{ padding: '0.4rem 1rem', fontSize: '0.9rem' }}>{t('start_quiz')}</Link>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default QuizzesPage;
