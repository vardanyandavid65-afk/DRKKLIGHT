import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useTranslation } from 'react-i18next';
import { Moon, Sun, Flame, Heart, LogOut, ChevronDown } from 'lucide-react';
import { FlagUS, FlagAM } from './Flags';

const Header = () => {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { t, i18n } = useTranslation();
  const currentLanguage = i18n.resolvedLanguage || i18n.language || 'en';
  const isEnglish = currentLanguage.startsWith('en');

  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onClick = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) setMenuOpen(false);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  const iconBtn = {
    background: 'transparent',
    border: '1px solid var(--border-color)',
    borderRadius: '10px',
    cursor: 'pointer',
    padding: '0.45rem',
    width: '36px',
    height: '36px',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    color: 'var(--text-primary)',
    transition: 'all 0.15s ease'
  };

  const level = user?.level || 1;
  const displayName = user ? (user.full_name?.trim() || user.email.split('@')[0]) : '';
  const avatarInitial = (displayName || user?.email || '?')[0].toUpperCase();
  const needed = level * 100;
  const xp = user?.xp || 0;

  return (
    <header style={{
      position: 'sticky',
      top: 0,
      zIndex: 10,
      backgroundColor: 'var(--bg-color)',
      borderBottom: '1px solid var(--border-color)',
      padding: '0.9rem 2rem',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'flex-end',
      gap: '0.75rem'
    }}>
      {/* Language */}
      <button
        onClick={() => i18n.changeLanguage(isEnglish ? 'hy' : 'en')}
        style={{
          ...iconBtn,
          width: 'auto',
          padding: '0.35rem 0.6rem'
        }}
        aria-label={isEnglish ? 'Switch to Armenian' : 'Switch to English'}
        title={isEnglish ? 'Switch to Armenian' : 'Switch to English'}
      >
        {isEnglish
          ? <FlagUS size={16} title="English" />
          : <FlagAM size={16} title="Armenian" />}
      </button>

      {/* Theme */}
      <button
        onClick={toggleTheme}
        style={{
          ...iconBtn,
          color: theme === 'light' ? '#6366f1' : '#f59e0b'
        }}
        aria-label={theme === 'light' ? (t('dark_mode') || 'Dark mode') : (t('light_mode') || 'Light mode')}
      >
        {theme === 'light'
          ? <Moon size={16} strokeWidth={2} aria-hidden />
          : <Sun size={16} strokeWidth={2} aria-hidden />}
      </button>

      {user ? (
        <>
          {/* Divider */}
          <div style={{ width: '1px', height: '28px', backgroundColor: 'var(--border-color)', margin: '0 0.25rem' }} />

          {/* Favorites */}
          <Link
            to="/articles?filter=liked"
            style={{
              ...iconBtn,
              textDecoration: 'none',
              color: '#ec4899'
            }}
            aria-label={t('favorites')}
            title={t('favorites')}
          >
            <Heart size={16} strokeWidth={2.2} fill="currentColor" aria-hidden />
          </Link>

          {/* User menu */}
          <div ref={menuRef} style={{ position: 'relative' }}>
            <button
              type="button"
              onClick={() => setMenuOpen((o) => !o)}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.6rem',
                padding: '0.3rem 0.7rem 0.3rem 0.35rem',
                backgroundColor: 'var(--bg-secondary)',
                border: '1px solid var(--border-color)',
                borderRadius: '999px',
                cursor: 'pointer',
                fontFamily: 'inherit',
                color: 'var(--text-primary)',
                transition: 'all 0.15s ease'
              }}
            >
              <div style={{
                width: '30px', height: '30px', borderRadius: '50%',
                background: 'linear-gradient(135deg, var(--primary-color), #8d5cf6)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                color: 'white', fontWeight: 700, fontSize: '0.85rem',
                flexShrink: 0
              }}>
                {avatarInitial}
              </div>
              <span style={{
                fontSize: '0.88rem', fontWeight: 600,
                maxWidth: '140px',
                whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'
              }}>
                {displayName}
              </span>
              {user.streak_days > 0 && (
                <span
                  style={{
                    fontSize: '0.78rem', color: '#f59e0b', fontWeight: 700,
                    display: 'inline-flex', alignItems: 'center', gap: '3px'
                  }}
                  title={t('current_streak')}
                >
                  <Flame size={13} strokeWidth={2.4} aria-hidden /> {user.streak_days}
                </span>
              )}
              <ChevronDown
                size={14}
                strokeWidth={2.4}
                aria-hidden
                style={{
                  color: 'var(--text-secondary)',
                  transition: 'transform 0.18s ease',
                  transform: menuOpen ? 'rotate(180deg)' : 'rotate(0deg)'
                }}
              />
            </button>

            {menuOpen && (
              <div
                role="menu"
                style={{
                  position: 'absolute',
                  top: 'calc(100% + 8px)',
                  right: 0,
                  minWidth: '260px',
                  backgroundColor: 'var(--bg-primary)',
                  border: '1px solid var(--border-color)',
                  borderRadius: '14px',
                  boxShadow: '0 12px 32px rgba(0,0,0,0.12)',
                  padding: '0.75rem',
                  zIndex: 20,
                  animation: 'dropdownFade 0.15s ease-out'
                }}
              >
                {/* Identity */}
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.75rem',
                  padding: '0.5rem',
                  borderRadius: '10px',
                  backgroundColor: 'var(--bg-secondary)'
                }}>
                  <div style={{
                    width: '40px', height: '40px', borderRadius: '50%',
                    background: 'linear-gradient(135deg, var(--primary-color), #8d5cf6)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    color: 'white', fontWeight: 700, fontSize: '1rem',
                    flexShrink: 0
                  }}>
                    {avatarInitial}
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0, flex: 1 }}>
                    <span style={{
                      fontSize: '0.85rem', fontWeight: 600,
                      whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'
                    }}>
                      {displayName}
                    </span>
                    <span style={{
                      fontSize: '0.72rem', color: 'var(--text-secondary)',
                      whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'
                    }}>
                      {user.email}
                    </span>
                    <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
                      {t('level')} {level} · {xp}/{needed} {t('xp')}
                    </span>
                  </div>
                </div>

                {/* Divider */}
                <div style={{ height: '1px', backgroundColor: 'var(--border-color)', margin: '0.6rem 0' }} />

                {/* Logout */}
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => { setMenuOpen(false); logout(); }}
                  style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.6rem',
                    padding: '0.6rem 0.7rem',
                    background: 'transparent',
                    border: 'none',
                    borderRadius: '10px',
                    cursor: 'pointer',
                    fontSize: '0.9rem',
                    fontWeight: 500,
                    fontFamily: 'inherit',
                    color: 'var(--text-primary)',
                    transition: 'all 0.12s ease',
                    textAlign: 'left'
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.backgroundColor = 'color-mix(in srgb, var(--error-color) 10%, transparent)';
                    e.currentTarget.style.color = 'var(--error-color)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.backgroundColor = 'transparent';
                    e.currentTarget.style.color = 'var(--text-primary)';
                  }}
                >
                  <LogOut size={16} strokeWidth={2} aria-hidden />
                  {t('logout')}
                </button>
              </div>
            )}
          </div>
        </>
      ) : (
        <Link to="/login" className="btn btn-primary" style={{ padding: '0.5rem 1.1rem', fontSize: '0.9rem' }}>
          {t('login')}
        </Link>
      )}
    </header>
  );
};

export default Header;
