import React from 'react';
import { Link, useLocation, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { Toaster } from 'react-hot-toast';
import { useTranslation } from 'react-i18next';

const Layout = () => {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const location = useLocation();
  const { t, i18n } = useTranslation();
  const currentLanguage = i18n.resolvedLanguage || i18n.language || 'en';
  const isEnglish = currentLanguage.startsWith('en');

  const navItems = [
    { path: '/', label: t('home'), icon: '🏠' },
    { path: '/articles', label: t('learn'), icon: '📚' },
    { path: '/challenges', label: t('challenges'), icon: '🎯' },
    { path: '/quizzes', label: t('quizzes'), icon: '📝' },
    { path: '/playground', label: t('playground'), icon: '💻' },
    { path: '/ai-chat', label: t('ai_chat'), icon: '🤖' },
  ];

  return (
    <div style={{ display: 'flex', minHeight: '100vh', backgroundColor: 'var(--bg-primary)', color: 'var(--text-primary)' }}>
      <Toaster position="top-right" />
      {/* Sidebar */}
      <aside style={{ 
        width: '260px', 
        backgroundColor: 'var(--bg-secondary)', 
        padding: '2rem 1.5rem', 
        display: 'flex', 
        flexDirection: 'column', 
        borderRight: '1px solid var(--border-color)',
        position: 'sticky',
        top: 0,
        height: '100vh',
        maxHeight: '100vh',
        overflow: 'hidden',
        flexShrink: 0,
        boxShadow: '2px 0 10px rgba(0,0,0,0.05)'
      }}>
        <div style={{ marginBottom: '3rem' }}>
            <Link to="/" style={{ textDecoration: 'none' }}>
                <h2 className="gradient-text" style={{ fontSize: '1.8rem', margin: 0, fontWeight: 800 }}>{t('brand_name')}</h2>
            </Link>
        </div>

        <nav style={{ flex: 1 }}>
            <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                {navItems.map(item => (
                    <li key={item.path} style={{ marginBottom: '0.8rem' }}>
                        <Link to={item.path} style={{ 
                            display: 'flex', 
                            alignItems: 'center', 
                            gap: '1rem', 
                            padding: '0.8rem 1.2rem', 
                            borderRadius: '12px',
                            color: location.pathname === item.path ? 'var(--primary-color)' : 'var(--text-primary)',
                            backgroundColor: location.pathname === item.path ? 'var(--bg-primary)' : 'transparent',
                            fontWeight: location.pathname === item.path ? 600 : 500,
                            transition: 'all 0.2s ease',
                            border: location.pathname === item.path ? '1px solid var(--border-color)' : '1px solid transparent'
                        }}>
                            <span style={{ fontSize: '1.2rem' }}>{item.icon}</span>
                            {item.label}
                        </Link>
                    </li>
                ))}
            </ul>
        </nav>
        
        {/* Progress Widget */}
        <div style={{
            marginBottom: '2rem',
            padding: '1.1rem',
            background: 'linear-gradient(135deg, rgba(99,102,241,0.10), rgba(141,92,246,0.10), rgba(236,72,153,0.08))',
            borderRadius: '16px',
            border: '1px solid var(--border-color)',
            position: 'relative',
            overflow: 'hidden'
        }}>
            <div aria-hidden style={{
                position: 'absolute', top: '-30px', right: '-30px',
                width: '90px', height: '90px', borderRadius: '50%',
                background: 'radial-gradient(circle, rgba(141,92,246,0.18), transparent 70%)',
                pointerEvents: 'none'
            }} />
            {user ? (() => {
                const level = user.level || 1;
                const needed = level * 100;
                const xp = user.xp || 0;
                const pct = Math.min((xp / needed) * 100, 100);
                return (
                <>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.7rem', marginBottom: '0.9rem', minWidth: 0 }}>
                        <div style={{
                            width: '40px', height: '40px', borderRadius: '12px',
                            background: 'linear-gradient(135deg, var(--primary-color), #8d5cf6)',
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            color: 'white', fontWeight: 800, fontSize: '1.1rem',
                            boxShadow: '0 4px 14px rgba(99,102,241,0.35)',
                            flexShrink: 0
                        }}>
                            {level}
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0, flex: 1 }}>
                            <span style={{
                                fontSize: '0.65rem', color: 'var(--text-secondary)',
                                textTransform: 'uppercase', letterSpacing: '0.5px',
                                fontWeight: 600, lineHeight: 1.2,
                                whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'
                            }}>{t('progress')}</span>
                            <span style={{
                                fontSize: '0.9rem', fontWeight: 700, lineHeight: 1.3,
                                whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'
                            }}>{t('level')} {level}</span>
                        </div>
                    </div>
                    <div style={{
                        height: '10px',
                        backgroundColor: 'var(--bg-secondary)',
                        borderRadius: '6px',
                        overflow: 'hidden',
                        position: 'relative',
                        border: '1px solid var(--border-color)'
                    }}>
                        <div style={{
                            width: `${pct}%`,
                            height: '100%',
                            background: 'linear-gradient(90deg, var(--primary-color), #8d5cf6, #ec4899)',
                            backgroundSize: '200% 100%',
                            borderRadius: '6px',
                            transition: 'width 0.6s ease',
                            boxShadow: '0 0 10px rgba(141,92,246,0.5)',
                            animation: 'progressShine 3s ease-in-out infinite'
                        }} />
                    </div>
                    <div style={{
                        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                        marginTop: '0.6rem', gap: '0.5rem', flexWrap: 'wrap'
                    }}>
                        <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', fontWeight: 600, whiteSpace: 'nowrap' }}>
                            {xp} / {needed} {t('xp')}
                        </span>
                        <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--primary-color)', whiteSpace: 'nowrap' }}>
                            {Math.round(pct)}%
                        </span>
                    </div>
                </>
                );
            })() : (
                <div style={{ textAlign: 'center', padding: '0.3rem 0' }}>
                    <div style={{ fontSize: '1.6rem', marginBottom: '0.3rem' }}>🎯</div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', lineHeight: 1.4, wordBreak: 'break-word' }}>
                        {t('login_to_track_progress')}
                    </div>
                </div>
            )}
        </div>

        <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 0.5rem' }}>
                <span style={{ fontSize: '0.85rem', fontWeight: 500, color: 'var(--text-secondary)' }}>{t('settings')}</span>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                    <button 
                        onClick={() => i18n.changeLanguage(isEnglish ? 'hy' : 'en')} 
                        style={{ 
                            background: 'transparent', 
                            border: '1px solid var(--border-color)', 
                            borderRadius: '8px', 
                            cursor: 'pointer', 
                            fontSize: '0.85rem', 
                            padding: '0.3rem 0.6rem', 
                            color: 'var(--text-primary)',
                            display: 'flex', alignItems: 'center', gap: '4px'
                        }}
                    >
                        {isEnglish ? '🇺🇸 EN' : '🇦🇲 HY'}
                    </button>
                    <button 
                        onClick={toggleTheme} 
                        style={{ 
                            background: 'var(--bg-primary)', 
                            border: '1px solid var(--border-color)', 
                            borderRadius: '8px',
                            cursor: 'pointer', 
                            fontSize: '1.2rem', 
                            padding: '0.3rem',
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            width: '32px'
                        }}
                    >
                        {theme === 'light' ? '🌙' : '☀️'}
                    </button>
                </div>
            </div>

            {user ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.8rem', padding: '0.5rem', backgroundColor: 'var(--bg-primary)', borderRadius: '12px', border: '1px solid var(--border-color)' }}>
                        <div style={{ width: '36px', height: '36px', borderRadius: '50%', background: 'linear-gradient(135deg, var(--primary-color), #8d5cf6)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white', fontWeight: 'bold' }}>
                            {user.email[0].toUpperCase()}
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden', flex: 1 }}>
                            <span style={{ fontSize: '0.85rem', fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{user.email.split('@')[0]}</span>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                                <span style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>{t('student')}</span>
                                {user.streak_days > 0 && <span style={{ fontSize: '0.7rem', color: '#f59e0b' }} title={t('current_streak')}>🔥 {user.streak_days}</span>}
                            </div>
                        </div>
                    </div>
                    <Link to="/articles?filter=liked" className="btn btn-outline" style={{ textAlign: 'center', fontSize: '0.9rem', padding: '0.6rem' }}>❤️ {t('favorites')}</Link>
                    <button onClick={logout} className="btn btn-outline" style={{ fontSize: '0.9rem', width: '100%', padding: '0.6rem', borderColor: 'var(--error-color)', color: 'var(--error-color)' }}>{t('logout')}</button>
                </div>
            ) : (
                 <Link to="/login" className="btn btn-primary" style={{ textAlign: 'center', width: '100%', padding: '0.8rem' }}>{t('login')}</Link>
            )}
        </div>
      </aside>

      {/* Main Content */}
      <main style={{ flex: 1, padding: '3rem 4rem', maxWidth: '1400px', margin: '0 0', overflowY: 'auto' }}>
        <Outlet />
      </main>
    </div>
  );
};

export default Layout;
