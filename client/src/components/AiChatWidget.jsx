import React, { useEffect, useMemo, useRef } from 'react';
import {
  AssistantRuntimeProvider,
  useLocalRuntime,
  ThreadPrimitive,
  ComposerPrimitive,
  MessagePrimitive,
  useMessagePartText,
} from '@assistant-ui/react';
import { useTranslation } from 'react-i18next';
import { Sparkles, ArrowUp } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeHighlight from 'rehype-highlight';
import 'highlight.js/styles/github-dark.css';

const API_URL = import.meta.env.VITE_API_URL || '';

// Render the assistant's text part as markdown. During streaming the text
// grows on every chunk; react-markdown re-renders fine on each update.
const MarkdownTextPart = () => {
  const part = useMessagePartText();
  return (
    <div className="aiw-md">
      <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeHighlight]}>
        {part.text || ''}
      </ReactMarkdown>
    </div>
  );
};

const UserMessage = () => (
  <MessagePrimitive.Root className="aiw-msg aiw-msg--user">
    <div className="aiw-bubble aiw-bubble--user">
      <MessagePrimitive.Parts />
    </div>
  </MessagePrimitive.Root>
);

const AssistantMessage = () => (
  <MessagePrimitive.Root className="aiw-msg aiw-msg--assistant">
    <div className="aiw-avatar" aria-hidden>AI</div>
    <div className="aiw-bubble aiw-bubble--assistant">
      <MessagePrimitive.Parts components={{ Text: MarkdownTextPart }} />
    </div>
  </MessagePrimitive.Root>
);

/**
 * Self-contained AI chat widget. Renders just the thread + composer;
 * no sidebar, no page chrome. Used by the full AiChatPage and by the
 * FloatingAiChat widget.
 */
const AiChatWidget = ({
  token,
  initialMessages = [],
  conversationId = null,
  onConversationResolved,
  compact = false,
  showSuggestions = true,
  showDisclaimer = true,
}) => {
  const { t } = useTranslation();

  const suggestions = [
    t('ai_suggestion_1'),
    t('ai_suggestion_2'),
    t('ai_suggestion_3'),
    t('ai_suggestion_4'),
  ];

  // Ref so the adapter closure always sees the latest id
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

        const returnedId = res.headers.get('X-Conversation-Id');
        if (returnedId) {
          const id = parseInt(returnedId, 10);
          convIdRef.current = id;
          if (onConversationResolved) onConversationResolved(id);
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
        className={`aiw-root ${compact ? 'aiw-root--compact' : ''}`}
      >
        <ThreadPrimitive.Viewport className="aiw-scroll">
          <ThreadPrimitive.Empty>
            <div className="aiw-empty">
              <div className="aiw-empty-icon">
                <Sparkles size={compact ? 22 : 30} strokeWidth={2.2} aria-hidden />
              </div>
              <h2 className="aiw-empty-title">{t('ai_how_can_i_help')}</h2>
              {!compact && (
                <p className="aiw-empty-sub">{t('ai_chat_empty_subtitle')}</p>
              )}
              {showSuggestions && (
                <div
                  className={`aiw-suggestions ${compact ? 'aiw-suggestions--compact' : ''}`}
                >
                  {suggestions.map((s) => (
                    <ThreadPrimitive.Suggestion
                      key={s}
                      prompt={s}
                      method="replace"
                      autoSend
                      asChild
                    >
                      <button className="aiw-suggestion">{s}</button>
                    </ThreadPrimitive.Suggestion>
                  ))}
                </div>
              )}
            </div>
          </ThreadPrimitive.Empty>

          <ThreadPrimitive.Messages
            components={{ UserMessage, AssistantMessage }}
          />
        </ThreadPrimitive.Viewport>

        <ComposerPrimitive.Root className="aiw-composer">
          <ComposerPrimitive.Input
            className="aiw-input"
            placeholder={t('ai_message_placeholder')}
            rows={1}
            maxRows={compact ? 5 : 8}
          />
          <ComposerPrimitive.Send
            className="aiw-send"
            aria-label={t('ai_send_aria')}
          >
            <ArrowUp size={18} strokeWidth={2.4} aria-hidden />
          </ComposerPrimitive.Send>
        </ComposerPrimitive.Root>

        {showDisclaimer && (
          <p className="aiw-disclaimer">{t('ai_disclaimer')}</p>
        )}
      </ThreadPrimitive.Root>
    </AssistantRuntimeProvider>
  );
};

export default AiChatWidget;
