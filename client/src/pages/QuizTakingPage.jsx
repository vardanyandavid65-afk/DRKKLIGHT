import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import axios from 'axios';
import { toast } from 'react-hot-toast';

const QuizTakingPage = () => {
  const { id } = useParams();
  const [quiz, setQuiz] = useState(null);
  const [answers, setAnswers] = useState({});
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    axios.get(`${import.meta.env.VITE_API_URL}/api/quizzes/${id}`)
      .then(res => {
        setQuiz(res.data);
        setLoading(false);
      })
      .catch(err => setLoading(false));
  }, [id]);

  const handleOptionChange = (questionId, optionIndex) => {
    setAnswers({ ...answers, [questionId]: optionIndex });
  };

  const handleSubmit = async () => {
    try {
      const res = await axios.post(`${import.meta.env.VITE_API_URL}/api/quizzes/${id}/submit`, { answers });
      setResult(res.data);
    } catch (error) {
      console.error(error);
      toast.error('Failed to submit quiz');
    }
  };

  if (loading) return <div>Loading...</div>;
  if (!quiz) return <div>Quiz not found</div>;

  if (result) {
    return (
      <div className="card text-center" style={{ maxWidth: '600px', margin: '0 auto' }}>
        <h2 className="mb-4">Quiz Results</h2>
        <div style={{ fontSize: '3rem', fontWeight: '800', margin: '2rem 0', color: result.score === result.total ? 'var(--primary-color)' : 'var(--text-color)' }}>
          {result.score} / {result.total}
        </div>
        <p className="text-sec" style={{ fontSize: '1.2rem', marginBottom: '2rem' }}>
            {result.score === result.total ? 'Perfect score! Great job!' : 'Good effort! Keep practicing.'}
        </p>
        <Link to="/quizzes" className="btn btn-primary" style={{ padding: '0.75rem 2rem' }}>Back to Quizzes</Link>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: '800px', margin: '0 auto' }}>
      <h2 className="mb-4">{quiz.title}</h2>
      <p className="text-sec" style={{ marginBottom: '2rem', fontSize: '1.1rem' }}>{quiz.description}</p>
      
      {quiz.questions.map((q, index) => (
        <div key={q.id} className="card mb-4">
          <h4 style={{ marginBottom: '1rem' }}>{index + 1}. {q.text}</h4>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            {q.options.map((option, optIdx) => (
              <label key={optIdx} style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', padding: '0.5rem', borderRadius: 'var(--radius)', backgroundColor: answers[q.id] === optIdx ? 'var(--bg-secondary)' : 'transparent', transition: 'background-color 0.2s' }}>
                <input
                  type="radio"
                  name={`q-${q.id}`}
                  value={optIdx}
                  checked={answers[q.id] === optIdx}
                  onChange={() => handleOptionChange(q.id, optIdx)}
                  style={{ marginRight: '1rem', accentColor: 'var(--primary-color)' }}
                />
                {option}
              </label>
            ))}
          </div>
        </div>
      ))}

      <button className="btn btn-primary" onClick={handleSubmit} style={{ marginTop: '1rem', padding: '0.75rem 2rem' }}>
        Submit Quiz
      </button>
    </div>
  );
};

export default QuizTakingPage;
