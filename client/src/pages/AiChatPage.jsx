import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Sparkles, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getAuthToken } from '../utils/aiAuth';
import AiChatWidget from '../components/AiChatWidget';

const API_URL = import.meta.env.VITE_API_URL || '';

const AiChatPage = () => {
  const { t } = useTranslation();
  const { user } = useAuth();
  const token = getAuthToken(user);

  const [conversations, setConversations] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [initialMessages, setInitialMessages] = useState([]);
  // viewKey forces <AiChatWidget /> remount so initialMessages takes effect
  const [viewKey, setViewKey] = useState(0);

  const authHeaders = useMemo(
    () => ({ Authorization: `Bearer ${token}` }),
    [token]
  );

  const loadConversations = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch(`${API_URL}/api/ai/conversations`, {
        headers: authHeaders,
      });
      if (res.ok) setConversations(await res.json());
    } catch (e) {
      console.error(e);
    }
  }, [token, authHeaders]);

  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  const openConversation = useCallback(
    async (id) => {
      try {
        const res = await fetch(`${API_URL}/api/ai/conversations/${id}`, {
          headers: authHeaders,
        });
        if (!res.ok) return;
        const data = await res.json();
        const msgs = data.messages.map((m) => ({
          role: m.role,
          content: [{ type: 'text', text: m.content }],
        }));
        setInitialMessages(msgs);
        setActiveId(id);
        setViewKey((k) => k + 1);
      } catch (e) {
        console.error(e);
      }
    },
    [authHeaders]
  );

  const newChat = useCallback(() => {
    setInitialMessages([]);
    setActiveId(null);
    setViewKey((k) => k + 1);
  }, []);

  const deleteConversation = useCallback(
    async (id, e) => {
      e.stopPropagation();
      if (!window.confirm(t('ai_delete_confirm'))) return;
      try {
        const res = await fetch(`${API_URL}/api/ai/conversations/${id}`, {
          method: 'DELETE',
          headers: authHeaders,
        });
        if (res.ok) {
          setConversations((prev) => prev.filter((c) => c.id !== id));
          if (activeId === id) newChat();
        }
      } catch (err) {
        console.error(err);
      }
    },
    [authHeaders, activeId, newChat, t]
  );

  const onConversationResolved = useCallback(
    (id) => {
      if (!activeId) setActiveId(id);
      // refresh sidebar so titles/ordering update
      loadConversations();
    },
    [activeId, loadConversations]
  );

  if (!user) {
    return (
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          flex: 1,
          textAlign: 'center',
        }}
      >
        <h2 style={{ marginBottom: '1rem' }}>{t('ai_please_login')}</h2>
        <Link to="/login" className="btn btn-primary" style={{ padding: '0.75rem 2rem' }}>
          {t('ai_go_to_login')}
        </Link>
      </div>
    );
  }

  return (
    <div
      style={{
        display: 'flex',
        flex: 1,
        minHeight: 0,
        gap: '1.5rem',
        maxWidth: '1200px',
        margin: '0 auto',
        width: '100%',
      }}
    >
      {/* Conversations Sidebar */}
      <aside
        style={{
          width: '240px',
          flexShrink: 0,
          display: 'flex',
          flexDirection: 'column',
          borderRight: '1px solid var(--border-color)',
          paddingRight: '1rem',
        }}
      >
        <button
          onClick={newChat}
          className="btn btn-primary"
          style={{
            padding: '0.6rem 1rem',
            borderRadius: '12px',
            fontWeight: 600,
            marginBottom: '1rem',
          }}
        >
          {t('ai_new_chat')}
        </button>

        <div
          style={{
            fontSize: '0.72rem',
            color: 'var(--text-secondary)',
            textTransform: 'uppercase',
            letterSpacing: '0.5px',
            marginBottom: '0.5rem',
            paddingLeft: '0.5rem',
          }}
        >
          {t('ai_recent')}
        </div>

        <div style={{ flex: 1, overflowY: 'auto' }} className="ai-chat-scroll">
          {conversations.length === 0 && (
            <div style={{ padding: '0.75rem', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
              {t('ai_no_conversations')}
            </div>
          )}
          {conversations.map((c) => (
            <div
              key={c.id}
              className={`conv-item ${activeId === c.id ? 'active' : ''}`}
              onClick={() => openConversation(c.id)}
            >
              <span className="conv-title" title={c.title}>{c.title}</span>
              <button
                className="conv-delete"
                onClick={(e) => deleteConversation(c.id, e)}
                aria-label={t('ai_delete_aria')}
              >
                <X size={14} strokeWidth={2.2} aria-hidden />
              </button>
            </div>
          ))}
        </div>
      </aside>

      {/* Main chat column */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
        {/* Header — slim version */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.65rem',
            padding: '0 0 0.85rem 0',
            borderBottom: '1px solid var(--border-color)',
            marginBottom: '0.25rem',
          }}
        >
          <div
            style={{
              width: '30px',
              height: '30px',
              borderRadius: '9px',
              background: 'linear-gradient(135deg, var(--primary-color), #8d5cf6)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#ffffff',
            }}
          >
            <Sparkles size={16} strokeWidth={2.2} aria-hidden />
          </div>
          <h1 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700 }}>
            {t('ai_assistant_title')}
          </h1>
        </div>

        <AiChatWidget
          key={viewKey}
          token={token}
          conversationId={activeId}
          initialMessages={initialMessages}
          onConversationResolved={onConversationResolved}
        />
      </div>
    </div>
  );
};

export default AiChatPage;
