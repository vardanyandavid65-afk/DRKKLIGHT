import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import axios from 'axios';
import Editor from '@monaco-editor/react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { toast } from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import confetti from 'canvas-confetti';
import { defineMonacoThemes } from '../utils/monacoThemes';

const ChallengeTakingPage = () => {
  const { t, i18n } = useTranslation();
  const { theme } = useTheme();
  const { id } = useParams();
  const { user, refreshUser } = useAuth();
  const [challenge, setChallenge] = useState(null);
  const [code, setCode] = useState('');
  const [output, setOutput] = useState('');
  const [passed, setPassed] = useState(false);

  useEffect(() => {
    axios.get(`${import.meta.env.VITE_API_URL}/api/challenges/${id}`)
      .then((res) => {
        setChallenge(res.data);
        setCode(res.data.starter_code);
      })
      .catch((err) => console.error(err));
  }, [id, i18n.resolvedLanguage]);

  const handleSubmit = async () => {
    if (!user) return toast.error(t('please_login_to_submit'));
    setOutput(t('running_tests'));
    setPassed(false);

    try {
      const res = await axios.post(`${import.meta.env.VITE_API_URL}/api/challenges/${id}/submit`, {
        code,
        userId: user.id
      });

      setOutput(res.data.output);
      if (res.data.passed) {
        toast.success(t('challenge_passed_xp', { xp: res.data.xp_gained }));
        setPassed(true);
        confetti({ particleCount: 150, spread: 80, origin: { y: 0.3 } });
        setTimeout(() => confetti({ particleCount: 80, spread: 100, origin: { y: 0.4, x: 0.3 } }), 200);
        setTimeout(() => confetti({ particleCount: 80, spread: 100, origin: { y: 0.4, x: 0.7 } }), 400);
        refreshUser();
      } else {
        toast.error(t('tests_failed_check_output'));
      }
    } catch (err) {
      console.error(err);
      toast.error(t('execution_failed'));
      setOutput(t('error_executing_code'));
    }
  };

  if (!challenge) return <div>{t('loading')}</div>;

  return (
    <div className="fade-in" style={{ height: 'calc(100vh - 100px)', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <Link to="/challenges" style={{ color: 'var(--text-secondary)', textDecoration: 'none', fontSize: '0.9rem' }}>{t('back_to_challenges')}</Link>
          <h2 style={{ margin: '0.5rem 0' }}>{challenge.title} <span style={{ fontSize: '1rem', color: 'var(--primary-color)' }}>(+{challenge.xp_reward} {t('xp')})</span></h2>
        </div>
        <button onClick={handleSubmit} className="btn btn-primary" style={{ padding: '0.8rem 2rem' }}>
          {t('run_and_submit')}
        </button>
      </div>

      <div className="markdown-body" style={{ color: 'var(--text-secondary)' }}>
        <ReactMarkdown remarkPlugins={[remarkGfm]}>
          {challenge.description}
        </ReactMarkdown>
      </div>

      <div style={{ display: 'flex', gap: '1rem', flex: 1, minHeight: 0 }}>
        <div style={{ flex: 1, border: '1px solid var(--border-color)', borderRadius: '12px', overflow: 'hidden', backgroundColor: 'var(--card-bg)' }}>
          <Editor
            height="100%"
            defaultLanguage="javascript"
            theme={theme === 'dark' ? 'app-dark' : 'app-light'}
            beforeMount={defineMonacoThemes}
            value={code}
            onChange={(val) => setCode(val)}
            options={{ minimap: { enabled: false }, fontSize: 14 }}
          />
        </div>
        <div style={{ width: '30%', backgroundColor: 'var(--card-bg)', color: 'var(--text-color)', border: '1px solid var(--border-color)', padding: '1rem', borderRadius: '12px', fontFamily: 'monospace', whiteSpace: 'pre-wrap', overflowY: 'auto' }}>
          <div style={{ borderBottom: '1px solid var(--border-color)', paddingBottom: '0.5rem', marginBottom: '0.5rem', fontWeight: 'bold' }}>{t('test_output')}</div>
          {passed && <div style={{ color: '#10b981', marginBottom: '1rem' }}>{t('passed')}</div>}
          {output}
        </div>
      </div>
    </div>
  );
};

export default ChallengeTakingPage;
