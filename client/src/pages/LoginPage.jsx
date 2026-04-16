import React, { useState } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { toast } from 'react-hot-toast';
import { useTranslation } from 'react-i18next';

const LoginPage = () => {
  const { t } = useTranslation();
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const navigate = useNavigate();
  const { login } = useAuth();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    const endpoint = isLogin ? '/api/auth/login' : '/api/auth/signup';

    try {
      const res = await axios.post(`${import.meta.env.VITE_API_URL}${endpoint}`, { email, password });

      if (res.data.token || res.data.user) {
        if (isLogin) {
          login(res.data.user);
          toast.success(t('login_successful'));
          navigate('/');
        } else {
          toast.success(t('signup_successful_please_login'));
          setIsLogin(true);
        }
      }
    } catch (err) {
      console.error(err);
      setError(err.response?.data?.message || t('an_error_occurred'));
    }
  };

  return (
    <div style={{ maxWidth: '400px', margin: '4rem auto' }}>
      <div className="card">
        <h2 className="text-center mb-4">{isLogin ? t('welcome') : t('create_account')}</h2>

        {error && <div style={{ backgroundColor: 'rgba(239, 68, 68, 0.1)', color: 'var(--danger-color)', padding: '0.75rem', borderRadius: 'var(--radius)', marginBottom: '1rem', fontSize: '0.9rem' }}>{error}</div>}

        <form onSubmit={handleSubmit}>
          <div className="mb-4">
            <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 500 }}>{t('email')}</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="input"
            />
          </div>
          <div className="mb-4">
            <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 500 }}>{t('password')}</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              className="input"
            />
          </div>
          <button type="submit" className="btn btn-primary" style={{ width: '100%' }}>
            {isLogin ? t('sign_in') : t('signup')}
          </button>
        </form>

        <p className="text-center text-sec" style={{ marginTop: '1.5rem', fontSize: '0.9rem' }}>
          {isLogin ? t('no_account_prompt') : t('already_have_account_prompt')}
          <button
            className="btn"
            style={{ padding: 0, textDecoration: 'underline', color: 'var(--primary-color)' }}
            onClick={() => setIsLogin(!isLogin)}
          >
            {isLogin ? t('signup') : t('sign_in')}
          </button>
        </p>
      </div>
    </div>
  );
};

export default LoginPage;
