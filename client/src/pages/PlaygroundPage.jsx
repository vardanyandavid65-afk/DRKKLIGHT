import React, { useState, useEffect } from 'react';
import axios from 'axios';
import CodeEditor from '../components/CodeEditor';
import { toast } from 'react-hot-toast';
import { useTranslation } from 'react-i18next';

const buildLanguages = (t) => ({
  javascript: { name: 'JavaScript', version: '18.15.0', defaultCode: t('playground_js_default_code') },
  python: { name: 'Python', version: '3.10.0', defaultCode: t('playground_py_default_code') },
  cpp: { name: 'C++', version: '10.2.0', defaultCode: `#include <iostream>\n\nint main() {\n    std::cout << "Hello, World!" << std::endl;\n    return 0;\n}` }
});

const PlaygroundPage = () => {
  const { t } = useTranslation();
  const LANGUAGES = React.useMemo(() => buildLanguages(t), [t]);
  const [language, setLanguage] = useState('javascript');
  const [code, setCode] = useState(() => buildLanguages(t).javascript.defaultCode);
  const [output, setOutput] = useState('');
  const [loading, setLoading] = useState(false);
  const [shareUrl, setShareUrl] = useState('');

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const shareId = params.get('shareId');
    if (shareId) {
      setLoading(true);
      axios.get(`${import.meta.env.VITE_API_URL}/api/snippets/${shareId}`)
        .then((res) => {
          setLanguage(res.data.language);
          setCode(res.data.source_code);
        })
        .catch((err) => console.error('Failed to load snippet', err))
        .finally(() => setLoading(false));
    }
  }, []);

  const handleLanguageChange = (e) => {
    const lang = e.target.value;
    setLanguage(lang);
    setCode(LANGUAGES[lang].defaultCode);
    setOutput('');
    setShareUrl('');
  };

  const handleShare = async () => {
    try {
      const res = await axios.post(`${import.meta.env.VITE_API_URL}/api/snippets`, { language, sourceCode: code });
      const url = `${window.location.origin}/playground?shareId=${res.data.id}`;
      setShareUrl(url);
      navigator.clipboard.writeText(url);
      toast.success(t('link_copied'));
    } catch (err) {
      console.error(err);
      toast.error(t('failed_to_share_code'));
    }
  };

  const handleRun = async () => {
    setLoading(true);
    setOutput(t('running'));
    try {
      const response = await axios.post(`${import.meta.env.VITE_API_URL}/api/execute`, {
        language,
        version: LANGUAGES[language].version,
        sourceCode: code
      });
      const result = response.data.run;
      setOutput(result ? (result.output || `${result.stdout}${result.stderr}`) : t('no_output'));
    } catch (error) {
      console.error(error);
      setOutput(`${t('error_executing_code_prefix')} ${error.message}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: 'calc(100vh - 120px)', gap: '1rem' }}>
      <div className="card text-center flex-between" style={{ padding: '0.75rem 1.5rem', marginBottom: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <h2 style={{ fontSize: '1.25rem', margin: 0 }}>{t('playground')}</h2>
          <select
            value={language}
            onChange={handleLanguageChange}
            className="input"
            style={{ width: 'auto', padding: '0.25rem 0.5rem', fontSize: '0.9rem' }}
          >
            {Object.keys(LANGUAGES).map((lang) => (
              <option key={lang} value={lang}>{LANGUAGES[lang].name}</option>
            ))}
          </select>
        </div>
        <div style={{ display: 'flex', gap: '1rem' }}>
          {shareUrl && <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', alignSelf: 'center' }}>{t('link_copied_short')}</span>}
          <button className="btn btn-outline" onClick={handleShare} style={{ padding: '0.5rem 1rem' }}>
            {t('share')}
          </button>
          <button className="btn btn-primary" onClick={handleRun} disabled={loading}>
            {loading ? t('running') : t('run_code')}
          </button>
        </div>
      </div>

      <div style={{ display: 'flex', flex: 1, gap: '1rem', minHeight: 0 }}>
        <div style={{ flex: 2, height: '100%' }}>
          <CodeEditor language={language} code={code} onChange={setCode} />
        </div>
        <div className="card" style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: '1rem', overflow: 'hidden', backgroundColor: 'var(--bg-secondary)', border: 'none' }}>
          <h3 style={{ fontSize: '1rem', marginBottom: '0.5rem', color: 'var(--text-secondary)' }}>{t('output')}</h3>
          <pre
            style={{
              flex: 1,
              overflow: 'auto',
              fontFamily: 'monospace',
              fontSize: '0.9rem',
              whiteSpace: 'pre-wrap',
              color: 'var(--text-color)',
              backgroundColor: 'var(--bg-color)',
              padding: '1rem',
              borderRadius: 'var(--radius)',
              border: '1px solid var(--border-color)'
            }}
          >
            {output}
          </pre>
        </div>
      </div>
    </div>
  );
};

export default PlaygroundPage;
