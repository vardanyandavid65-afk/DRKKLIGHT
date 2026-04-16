import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Sparkles, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getAuthToken } from '../utils/aiAuth';
import AiChatWidget from './AiChatWidget';

// Hide the floating chat on these routes
const isHiddenRoute = (pathname) => {
  if (pathname === '/ai-chat') return true;            // full chat page already
  if (pathname.startsWith('/quizzes/')) return true;   // quiz-taking is fullscreen
  return false;
};

const FloatingAiChat = () => {
  const { t } = useTranslation();
  const { user } = useAuth();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  // Persist the conversation id across open/close within the same page load
  const [conversationId, setConversationId] = useState(null);

  if (isHiddenRoute(location.pathname)) return null;

  const token = getAuthToken(user);

  return (
    <>
      <button
        type="button"
        className="fab-ai"
        onClick={() => setOpen((o) => !o)}
        aria-label={open ? t('ai_close_chat_aria') : t('ai_open_chat_aria')}
        aria-expanded={open}
      >
        {open ? (
          <X size={22} strokeWidth={2.4} aria-hidden />
        ) : (
          <Sparkles size={22} strokeWidth={2.4} aria-hidden />
        )}
      </button>

      {open && (
        <div
          className="fab-ai-panel"
          role="dialog"
          aria-label={t('ai_assistant_title')}
        >
          <div className="fab-ai-head">
            <div className="fab-ai-head-icon">
              <Sparkles size={16} strokeWidth={2.4} aria-hidden />
            </div>
            <div className="fab-ai-head-title">{t('ai_assistant_title')}</div>
            <button
              type="button"
              className="fab-ai-head-btn"
              onClick={() => setOpen(false)}
              aria-label={t('ai_close_chat_aria')}
            >
              <X size={16} strokeWidth={2.4} aria-hidden />
            </button>
          </div>

          <div className="fab-ai-body">
            {user && token ? (
              <AiChatWidget
                token={token}
                conversationId={conversationId}
                onConversationResolved={(id) => {
                  if (!conversationId) setConversationId(id);
                }}
                compact
                showDisclaimer={false}
              />
            ) : (
              <div className="fab-ai-login">
                <Sparkles
                  size={28}
                  strokeWidth={2.2}
                  aria-hidden
                  color="var(--primary-color)"
                />
                <p>{t('ai_please_login')}</p>
                <Link
                  to="/login"
                  className="btn btn-primary"
                  style={{ padding: '0.55rem 1.25rem' }}
                  onClick={() => setOpen(false)}
                >
                  {t('ai_go_to_login')}
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
};

export default FloatingAiChat;
