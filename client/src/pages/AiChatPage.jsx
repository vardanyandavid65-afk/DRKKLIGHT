import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AssistantRuntimeProvider,
  useLocalRuntime,
  ThreadPrimitive,
  ComposerPrimitive,
  MessagePrimitive,
} from '@assistant-ui/react';
import { useAuth } from '../context/AuthContext';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

const API_URL = import.meta.env.VITE_API_URL || '';

export const getAuthToken = (user) => (user ? btoa(String(user.id)) : null);

// ---------- UI sub-components ----------

const UserMessage = () => (
  <MessagePrimitive.Root
    style={{ display: 'flex', justifyContent: 'flex-end', padding: '0.5rem 0' }}
  >
    <div
      style={{
        maxWidth: '80%',
        padding: '0.75rem 1.1rem',
        borderRadius: '20px 20px 4px 20px',
        backgroundColor: 'var(--primary-color)',
        color: '#ffffff',
        lineHeight: 1.6,
        fontSize: '0.95rem',
        whiteSpace: 'pre-wrap',
        wordBreak: 'break-word',
        boxShadow: '0 1px 2px rgba(0,0,0,0.08)',
      }}
    >
      <MessagePrimitive.Parts />
    </div>
  </MessagePrimitive.Root>
);

const AssistantMessage = () => (
  <MessagePrimitive.Root
    style={{
      display: 'flex',
      alignItems: 'flex-start',
      gap: '0.85rem',
      padding: '0.75rem 0',
    }}
  >
    <div
      aria-hidden
      style={{
        width: '32px',
        height: '32px',
        flexShrink: 0,
        borderRadius: '50%',
        background: 'linear-gradient(135deg, var(--primary-color), #8d5cf6)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        color: '#ffffff',
        fontSize: '0.85rem',
        fontWeight: 700,
        marginTop: '2px',
      }}
    >
      AI
    </div>
    <div
      style={{
        flex: 1,
        color: 'var(--text-color)',
        lineHeight: 1.7,
        fontSize: '0.95rem',
        whiteSpace: 'pre-wrap',
        wordBreak: 'break-word',
        paddingTop: '4px',
      }}
    >
      <MessagePrimitive.Parts />
    </div>
  </MessagePrimitive.Root>
);

// ---------- ChatView (re-mounted whenever the active conversation changes) ----------

export const ChatView = ({ token, conversationId, initialMessages, onConversationResolved }) => {
  const { t } = useTranslation();
  const suggestions = [
    t('ai_suggestion_1'),
    t('ai_suggestion_2'),
    t('ai_suggestion_3'),
    t('ai_suggestion_4'),
  ];
  // Ref because we need the adapter closure to see the latest id
  const convIdRef = useRef(conversationId);
  useEffect(() => {
    convIdRef.current = conversationId;
  }, [conversationId]);

  const adapter = useMemo(
    () => ({
      async *run({ messages, abortSignal }) {
        const res = await fetch(`${API_URL}/api/ai/chat`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            conversationId: convIdRef.current || null,
            messages: messages.map((m) => ({
              role: m.role,
              content: m.content
                .map((c) => (c.type === 'text' ? c.text : ''))
                .join(''),
            })),
          }),
          signal: abortSignal,
        });

        if (!res.ok || !res.body) {
          const errText = await res.text().catch(() => '');
          throw new Error(`AI request failed: ${res.status} ${errText}`);
        }

        // Learn (or confirm) the conversation id from the response
        const returnedId = res.headers.get('X-Conversation-Id');
        if (returnedId && onConversationResolved) {
          onConversationResolved(parseInt(returnedId, 10));
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let text = '';
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          text += decoder.decode(value, { stream: true });
          yield { content: [{ type: 'text', text }] };
        }
      },
    }),
    [token, onConversationResolved]
  );

  const runtime = useLocalRuntime(adapter, { initialMessages });

  return (
    <AssistantRuntimeProvider runtime={runtime}>
      <ThreadPrimitive.Root
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          minHeight: 0,
        }}
      >
        <ThreadPrimitive.Viewport
          className="ai-chat-scroll"
          style={{
            flex: 1,
            overflowY: 'auto',
            padding: '1rem 0.25rem',
            scrollBehavior: 'smooth',
          }}
        >
          <ThreadPrimitive.Empty>
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                height: '100%',
                textAlign: 'center',
                padding: '2rem 1rem',
              }}
            >
              <div
                style={{
                  width: '64px',
                  height: '64px',
                  borderRadius: '20px',
                  background:
                    'linear-gradient(135deg, var(--primary-color), #8d5cf6)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#ffffff',
                  fontSize: '2rem',
                  marginBottom: '1.25rem',
                  boxShadow: '0 8px 24px rgba(99, 102, 241, 0.3)',
                }}
              >
                ✦
              </div>
              <h2
                style={{
                  margin: 0,
                  fontSize: '1.5rem',
                  fontWeight: 700,
                  marginBottom: '0.5rem',
                }}
              >
                {t('ai_how_can_i_help')}
              </h2>
              <p
                style={{
                  margin: 0,
                  color: 'var(--text-secondary)',
                  fontSize: '0.95rem',
                  marginBottom: '2rem',
                  maxWidth: '480px',
                }}
              >
                {t('ai_chat_empty_subtitle')}
              </p>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(2, 1fr)',
                  gap: '0.75rem',
                  width: '100%',
                  maxWidth: '560px',
                }}
              >
                {suggestions.map((s) => (
                  <ThreadPrimitive.Suggestion
                    key={s}
                    prompt={s}
                    method="replace"
                    autoSend
                    asChild
                  >
                    <button className="ai-suggestion">{s}</button>
                  </ThreadPrimitive.Suggestion>
                ))}
              </div>
            </div>
          </ThreadPrimitive.Empty>

          <ThreadPrimitive.Messages
            components={{ UserMessage, AssistantMessage }}
          />
        </ThreadPrimitive.Viewport>

        <ComposerPrimitive.Root
          style={{
            display: 'flex',
            alignItems: 'flex-end',
            gap: '0.6rem',
            padding: '0.6rem',
            marginTop: '0.75rem',
            border: '1px solid var(--border-color)',
            borderRadius: '18px',
            backgroundColor: 'var(--card-bg)',
            boxShadow: '0 4px 20px rgba(0, 0, 0, 0.04)',
          }}
        >
          <ComposerPrimitive.Input
            className="ai-chat-input"
            placeholder={t('ai_message_placeholder')}
            rows={1}
            maxRows={8}
            style={{
              flex: 1,
              resize: 'none',
              border: 'none',
              outline: 'none',
              padding: '0.65rem 0.75rem',
              backgroundColor: 'transparent',
              color: 'var(--text-color)',
              fontSize: '0.95rem',
              fontFamily: 'inherit',
              lineHeight: 1.5,
            }}
          />
          <ComposerPrimitive.Send
            className="ai-chat-send"
            style={{
              border: 'none',
              cursor: 'pointer',
              background:
                'linear-gradient(135deg, var(--primary-color), #8d5cf6)',
              color: '#ffffff',
              width: '40px',
              height: '40px',
              borderRadius: '12px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '1.1rem',
              flexShrink: 0,
            }}
            aria-label={t('ai_send_aria')}
          >
            ↑
          </ComposerPrimitive.Send>
        </ComposerPrimitive.Root>

        <p
          style={{
            textAlign: 'center',
            fontSize: '0.75rem',
            color: 'var(--text-secondary)',
            margin: '0.5rem 0 0 0',
          }}
        >
          {t('ai_disclaimer')}
        </p>
      </ThreadPrimitive.Root>
    </AssistantRuntimeProvider>
  );
};

// ---------- Page ----------

const AiChatPage = () => {
  const { t } = useTranslation();
  const { user } = useAuth();
  const token = getAuthToken(user);

  const [conversations, setConversations] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [initialMessages, setInitialMessages] = useState([]);
  // viewKey forces <ChatView /> remount so initialMessages takes effect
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
    [authHeaders, activeId, newChat]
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
          height: 'calc(100vh - 6rem)',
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
    <>
      <style>{`
        .ai-chat-input::placeholder { color: var(--text-secondary); opacity: 0.7; }
        .ai-chat-input:focus { border-color: var(--primary-color); box-shadow: 0 0 0 3px color-mix(in srgb, var(--primary-color) 18%, transparent); }
        .ai-chat-scroll::-webkit-scrollbar { width: 8px; }
        .ai-chat-scroll::-webkit-scrollbar-thumb { background: var(--border-color); border-radius: 4px; }
        .ai-chat-send { transition: transform 0.15s ease, opacity 0.15s ease; }
        .ai-chat-send:hover { transform: translateY(-1px); }
        .ai-chat-send:disabled { opacity: 0.5; cursor: not-allowed; }
        .ai-suggestion {
          text-align: left;
          padding: 0.85rem 1rem;
          border: 1px solid var(--border-color);
          border-radius: 12px;
          background: var(--card-bg);
          color: var(--text-color);
          font-size: 0.9rem;
          cursor: pointer;
          transition: all 0.15s ease;
        }
        .ai-suggestion:hover { border-color: var(--primary-color); transform: translateY(-1px); }
        .conv-item {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 0.5rem;
          padding: 0.65rem 0.8rem;
          border-radius: 10px;
          cursor: pointer;
          color: var(--text-color);
          font-size: 0.88rem;
          transition: background 0.15s ease;
          border: 1px solid transparent;
        }
        .conv-item:hover { background: var(--bg-secondary); }
        .conv-item.active { background: var(--bg-secondary); border-color: var(--border-color); }
        .conv-item .conv-title {
          flex: 1;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        .conv-delete {
          background: transparent;
          border: none;
          cursor: pointer;
          color: var(--text-secondary);
          font-size: 0.95rem;
          opacity: 0;
          transition: opacity 0.15s ease;
          padding: 2px 6px;
          border-radius: 6px;
        }
        .conv-item:hover .conv-delete { opacity: 1; }
        .conv-delete:hover { background: var(--border-color); color: var(--text-color); }
      `}</style>

      <div
        style={{
          display: 'flex',
          height: 'calc(100vh - 6rem)',
          gap: '1.5rem',
          maxWidth: '1200px',
          margin: '0 auto',
          width: '100%',
        }}
      >
        {/* Conversations Sidebar */}
        <aside
          style={{
            width: '260px',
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
              padding: '0.7rem 1rem',
              borderRadius: '12px',
              fontWeight: 600,
              marginBottom: '1rem',
            }}
          >
            {t('ai_new_chat')}
          </button>

          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '0.5rem', paddingLeft: '0.5rem' }}>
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
                  ✕
                </button>
              </div>
            ))}
          </div>
        </aside>

        {/* Main chat column */}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
          {/* Header */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.85rem',
              padding: '0.5rem 0 1.25rem 0',
              borderBottom: '1px solid var(--border-color)',
              marginBottom: '0.5rem',
            }}
          >
            <div
              style={{
                width: '40px',
                height: '40px',
                borderRadius: '12px',
                background: 'linear-gradient(135deg, var(--primary-color), #8d5cf6)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#ffffff',
                fontSize: '1.2rem',
                fontWeight: 700,
                boxShadow: '0 4px 12px rgba(99, 102, 241, 0.25)',
              }}
            >
              ✦
            </div>
            <div>
              <h1 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 700, letterSpacing: '-0.01em' }}>
                {t('ai_assistant_title')}
              </h1>
              <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                {t('ai_assistant_subtitle')}
              </p>
            </div>
          </div>

          <ChatView
            key={viewKey}
            token={token}
            conversationId={activeId}
            initialMessages={initialMessages}
            onConversationResolved={onConversationResolved}
          />
        </div>
      </div>
    </>
  );
};

export default AiChatPage;
