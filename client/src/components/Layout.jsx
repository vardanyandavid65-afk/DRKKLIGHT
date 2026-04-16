import React from 'react';
import { Link, useLocation, Outlet, Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Toaster } from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import Header from './Header';
import FloatingAiChat from './FloatingAiChat';
import {
  Home,
  BookOpen,
  Target,
  FileText,
  Code2,
  Bot,
} from 'lucide-react';

const Layout = () => {
  const { user } = useAuth();
  const location = useLocation();
  const { t } = useTranslation();

  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;

  const navItems = [
    { path: '/', label: t('home'), Icon: Home },
    { path: '/articles', label: t('learn'), Icon: BookOpen },
    { path: '/challenges', label: t('challenges'), Icon: Target },
    { path: '/quizzes', label: t('quizzes'), Icon: FileText },
    { path: '/playground', label: t('playground'), Icon: Code2 },
    { path: '/ai-chat', label: t('ai_chat'), Icon: Bot },
  ];

  return (
    <div style={{ display: 'flex', height: '100vh', overflow: 'hidden', backgroundColor: 'var(--bg-primary)', color: 'var(--text-primary)' }}>
      <Toaster position="top-right" />
      {/* Sidebar */}
      <aside style={{
        width: '280px',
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
                            gap: '0.85rem',
                            padding: '0.75rem 1rem',
                            borderRadius: '12px',
                            color: location.pathname === item.path ? 'var(--primary-color)' : 'var(--text-primary)',
                            backgroundColor: location.pathname === item.path ? 'var(--bg-primary)' : 'transparent',
                            fontWeight: location.pathname === item.path ? 600 : 500,
                            fontSize: '0.95rem',
                            transition: 'all 0.2s ease',
                            border: location.pathname === item.path ? '1px solid var(--border-color)' : '1px solid transparent',
                            textDecoration: 'none'
                        }}>
                            <item.Icon size={18} strokeWidth={2} aria-hidden style={{ flexShrink: 0 }} />
                            <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{item.label}</span>
                        </Link>
                    </li>
                ))}
            </ul>
        </nav>
        
        {/* Progress Widget */}
        <div style={{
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
                    <div style={{ marginBottom: '0.3rem', display: 'flex', justifyContent: 'center', color: 'var(--primary-color)' }}>
                        <Target size={26} strokeWidth={2} aria-hidden />
                    </div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', lineHeight: 1.4, wordBreak: 'break-word' }}>
                        {t('login_to_track_progress')}
                    </div>
                </div>
            )}
        </div>

      </aside>

      {/* Main Content */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
        <Header />
        <main style={{ flex: 1, padding: '3rem 4rem', maxWidth: '1400px', width: '100%', display: 'flex', flexDirection: 'column', minHeight: 0, overflowY: 'auto' }}>
          <Outlet />
        </main>
      </div>

      {/* Global floating AI chat (hides itself on /ai-chat and /quizzes/:id) */}
      <FloatingAiChat />
    </div>
  );
};

export default Layout;
