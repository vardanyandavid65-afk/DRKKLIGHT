import React, { useMemo, useState } from 'react';
import axios from 'axios';
import { Navigate, useNavigate } from 'react-router-dom';
import { Check, X, Moon, Sun } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { toast } from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import { FlagUS, FlagAM } from '../components/Flags';

const PASSWORD_RULES = [
  { key: 'length', test: (p) => p.length >= 6 },
  { key: 'lower', test: (p) => /[a-z]/.test(p) },
  { key: 'upper', test: (p) => /[A-Z]/.test(p) },
];

const LoginPage = () => {
  const { t, i18n } = useTranslation();
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const navigate = useNavigate();
  const { user, login } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const currentLanguage = i18n.resolvedLanguage || i18n.language || 'en';
  const isEnglish = currentLanguage.startsWith('en');

  if (user) return <Navigate to="/" replace />;

  const iconBtnBase = {
    width: '36px',
    height: '36px',
    borderRadius: '10px',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    padding: '0.45rem',
    transition: 'all 0.15s ease',
    fontFamily: 'inherit',
  };

  const ruleResults = useMemo(
    () => PASSWORD_RULES.map((r) => ({ key: r.key, ok: r.test(password) })),
    [password]
  );
  const allRulesPass = ruleResults.every((r) => r.ok);
  const passwordsMatch = password.length > 0 && password === confirmPassword;
  const canSubmitSignup = allRulesPass && passwordsMatch && fullName.trim().length > 0;

  const switchMode = () => {
    setIsLogin(!isLogin);
    setError('');
    setPassword('');
    setConfirmPassword('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!isLogin && !canSubmitSignup) {
      if (!passwordsMatch) setError(t('passwords_do_not_match'));
      else if (!allRulesPass) setError(t('password_too_weak'));
      return;
    }

    setSubmitting(true);
    const endpoint = isLogin ? '/api/auth/login' : '/api/auth/signup';
    const body = isLogin ? { email, password } : { email, password, fullName: fullName.trim() };

    try {
      const res = await axios.post(`${import.meta.env.VITE_API_URL}${endpoint}`, body);

      if (res.data.token || res.data.user) {
        if (isLogin) {
          login(res.data.user);
          toast.success(t('login_successful'));
          navigate('/');
        } else {
          toast.success(t('signup_successful_please_login'));
          setIsLogin(true);
          setPassword('');
          setConfirmPassword('');
        }
      }
    } catch (err) {
      console.error(err);
      setError(err.response?.data?.message || t('an_error_occurred'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="login-split"
      style={{
        minHeight: '100vh',
        display: 'grid',
        gridTemplateColumns: 'minmax(0, 1.2fr) minmax(0, 1fr)',
        backgroundColor: 'var(--bg-primary)',
        color: 'var(--text-primary)',
      }}
    >
      {/* Left — dark blurry aurora panel */}
      <aside
        className="login-hero"
        style={{
          position: 'relative',
          overflow: 'hidden',
          margin: '1rem',
          padding: '3rem',
          borderRadius: '28px',
          border: '1px solid var(--border-color)',
          color: 'white',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          backgroundColor: '#05070f',
          boxShadow: '0 20px 40px -20px rgba(0,0,0,0.5)',
          isolation: 'isolate',
        }}
      >
        {/* Aurora blobs — cool midnight palette */}
        <span
          aria-hidden
          style={{
            position: 'absolute',
            top: '-25%',
            left: '-20%',
            width: '70%',
            height: '70%',
            borderRadius: '50%',
            background: 'radial-gradient(closest-side, #06b6d4, transparent 70%)',
            filter: 'blur(130px)',
            opacity: 0.65,
            zIndex: -1,
          }}
        />
        <span
          aria-hidden
          style={{
            position: 'absolute',
            bottom: '-30%',
            right: '-25%',
            width: '75%',
            height: '75%',
            borderRadius: '50%',
            background: 'radial-gradient(closest-side, #a855f7, transparent 70%)',
            filter: 'blur(150px)',
            opacity: 0.8,
            zIndex: -1,
          }}
        />
        <span
          aria-hidden
          style={{
            position: 'absolute',
            top: '35%',
            left: '35%',
            width: '45%',
            height: '45%',
            borderRadius: '50%',
            background: 'radial-gradient(closest-side, #f43f5e, transparent 70%)',
            filter: 'blur(140px)',
            opacity: 0.45,
            zIndex: -1,
          }}
        />
        {/* Subtle top gloss */}
        <span
          aria-hidden
          style={{
            position: 'absolute',
            inset: 0,
            background:
              'radial-gradient(1200px 400px at 50% -10%, rgba(255,255,255,0.06), transparent 60%)',
            zIndex: -1,
          }}
        />
        {/* Fine grain overlay */}
        <span
          aria-hidden
          style={{
            position: 'absolute',
            inset: 0,
            background:
              'linear-gradient(to bottom right, rgba(255,255,255,0.04), transparent 40%), linear-gradient(to top left, rgba(0,0,0,0.3), transparent 40%)',
            zIndex: -1,
          }}
        />

        <div>
          <h1 style={{ margin: 0, fontSize: '1.75rem', fontWeight: 800, letterSpacing: '-0.02em' }}>
            {t('brand_name')}
          </h1>
        </div>

        <div style={{ maxWidth: '520px' }}>
          <h2
            style={{
              margin: 0,
              fontSize: 'clamp(2rem, 3.6vw, 3rem)',
              lineHeight: 1.1,
              fontWeight: 700,
              letterSpacing: '-0.02em',
            }}
          >
            {t('login_hero_title')}
          </h2>
          <p style={{ marginTop: '1rem', fontSize: '1.05rem', lineHeight: 1.55, color: 'rgba(255,255,255,0.78)' }}>
            {t('login_hero_subtitle')}
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem' }}>
          <span style={{ fontSize: '0.85rem', color: 'rgba(255,255,255,0.6)' }}>
            © {new Date().getFullYear()} {t('brand_name')}
          </span>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={t('theme')}
            title={t('theme')}
            style={{
              ...iconBtnBase,
              border: '1px solid rgba(255,255,255,0.22)',
              backgroundColor: 'rgba(255,255,255,0.08)',
              color: 'white',
              backdropFilter: 'blur(6px)',
            }}
            onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.14)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.08)'; }}
          >
            {theme === 'dark' ? <Sun size={16} strokeWidth={2} aria-hidden /> : <Moon size={16} strokeWidth={2} aria-hidden />}
          </button>
        </div>
      </aside>

      {/* Right — form */}
      <main
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '3rem 1.5rem',
        }}
      >
        <div style={{ width: '100%', maxWidth: '420px' }}>
          <h2 style={{ margin: 0, fontSize: '2rem', fontWeight: 700, letterSpacing: '-0.02em' }}>
            {isLogin ? t('welcome') : t('create_account')}
          </h2>
          <p style={{ marginTop: '0.5rem', color: 'var(--text-secondary)' }}>
            {isLogin ? t('no_account_prompt') : t('already_have_account_prompt')}
            <button
              type="button"
              onClick={switchMode}
              style={{
                background: 'none',
                border: 'none',
                padding: 0,
                color: 'var(--primary-color)',
                fontWeight: 600,
                cursor: 'pointer',
                fontSize: 'inherit',
                fontFamily: 'inherit',
              }}
            >
              {isLogin ? t('signup') : t('sign_in')}
            </button>
          </p>

          {error && (
            <div
              style={{
                marginTop: '1.5rem',
                backgroundColor: 'rgba(239, 68, 68, 0.1)',
                color: 'var(--danger-color)',
                padding: '0.75rem 1rem',
                borderRadius: 'var(--radius)',
                fontSize: '0.9rem',
              }}
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} style={{ marginTop: '2rem', display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
            {!isLogin && (
              <div>
                <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 500, fontSize: '0.9rem' }}>
                  {t('full_name')}
                </label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                  className="input"
                  autoComplete="name"
                />
              </div>
            )}

            <div>
              <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 500, fontSize: '0.9rem' }}>
                {t('email')}
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="input"
                autoComplete="email"
              />
            </div>

            <div>
              <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 500, fontSize: '0.9rem' }}>
                {t('password')}
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="input"
                autoComplete={isLogin ? 'current-password' : 'new-password'}
              />
            </div>

            {!isLogin && (
              <>
                <div>
                  <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 500, fontSize: '0.9rem' }}>
                    {t('confirm_password')}
                  </label>
                  <input
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                    className="input"
                    autoComplete="new-password"
                  />
                  {confirmPassword.length > 0 && !passwordsMatch && (
                    <div style={{ marginTop: '0.4rem', fontSize: '0.8rem', color: 'var(--danger-color)' }}>
                      {t('passwords_do_not_match')}
                    </div>
                  )}
                </div>

                <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                  {ruleResults.map((r) => (
                    <li
                      key={r.key}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.5rem',
                        fontSize: '0.82rem',
                        color: r.ok ? '#16a34a' : 'var(--text-secondary)',
                        transition: 'color 0.15s ease',
                      }}
                    >
                      {r.ok ? (
                        <Check size={14} strokeWidth={2.4} aria-hidden />
                      ) : (
                        <X size={14} strokeWidth={2.4} aria-hidden />
                      )}
                      {t(`password_rule_${r.key}`)}
                    </li>
                  ))}
                </ul>
              </>
            )}

            <button
              type="submit"
              className="btn btn-primary"
              style={{
                width: '100%',
                padding: '0.85rem',
                marginTop: '0.25rem',
                opacity: submitting || (!isLogin && !canSubmitSignup) ? 0.6 : 1,
                cursor: submitting || (!isLogin && !canSubmitSignup) ? 'not-allowed' : 'pointer',
              }}
              disabled={submitting || (!isLogin && !canSubmitSignup)}
            >
              {isLogin ? t('sign_in') : t('signup')}
            </button>
          </form>
        </div>
      </main>

      <button
        type="button"
        onClick={() => i18n.changeLanguage(isEnglish ? 'hy' : 'en')}
        aria-label={isEnglish ? 'Switch to Armenian' : 'Switch to English'}
        title={isEnglish ? 'Switch to Armenian' : 'Switch to English'}
        style={{
          ...iconBtnBase,
          position: 'fixed',
          top: '1.25rem',
          right: '1.25rem',
          width: 'auto',
          padding: '0.35rem 0.6rem',
          border: '1px solid var(--border-color)',
          backgroundColor: 'var(--bg-primary)',
          color: 'var(--text-primary)',
          zIndex: 10,
        }}
      >
        {isEnglish ? <FlagUS size={16} title="English" /> : <FlagAM size={16} title="Armenian" />}
      </button>

      <style>{`
        @media (max-width: 860px) {
          .login-split { grid-template-columns: 1fr !important; }
          .login-hero { display: none; }
        }
      `}</style>
    </div>
  );
};

export default LoginPage;
