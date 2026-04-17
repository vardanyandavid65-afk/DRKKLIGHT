const express = require('express');
const db = require('../db');
const { getOpenAI } = require('../services/openaiClient');
const { searchRelevant } = require('../services/embeddings');

const router = express.Router();

const CHAT_MODEL = process.env.OPENAI_MODEL || 'gpt-4o-mini';

// ---------- auth middleware (cheat-token: base64 of user id) ----------
function requireAuth(req, res, next) {
  const header = req.headers['authorization'] || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Missing auth token' });
  try {
    const userId = parseInt(Buffer.from(token, 'base64').toString('ascii'), 10);
    if (!Number.isFinite(userId)) throw new Error('bad id');
    req.userId = userId;
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid token' });
  }
}

// ---------- conversations CRUD ----------
router.get('/conversations', requireAuth, async (req, res) => {
  try {
    const { rows } = await db.query(
      `SELECT id, title, created_at, updated_at
         FROM ai_conversations
        WHERE user_id = $1
        ORDER BY updated_at DESC`,
      [req.userId]
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to list conversations' });
  }
});

router.post('/conversations', requireAuth, async (req, res) => {
  try {
    const { rows } = await db.query(
      `INSERT INTO ai_conversations (user_id, title) VALUES ($1, $2)
       RETURNING id, title, created_at, updated_at`,
      [req.userId, 'New chat']
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to create conversation' });
  }
});

router.get('/conversations/:id', requireAuth, async (req, res) => {
  try {
    const convId = parseInt(req.params.id, 10);
    const conv = await db.query(
      'SELECT id, title FROM ai_conversations WHERE id = $1 AND user_id = $2',
      [convId, req.userId]
    );
    if (conv.rowCount === 0) return res.status(404).json({ error: 'Not found' });
    const { rows: messages } = await db.query(
      `SELECT id, role, content, created_at
         FROM ai_messages
        WHERE conversation_id = $1
        ORDER BY id ASC`,
      [convId]
    );
    res.json({ conversation: conv.rows[0], messages });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to load conversation' });
  }
});

router.delete('/conversations/:id', requireAuth, async (req, res) => {
  try {
    const convId = parseInt(req.params.id, 10);
    const result = await db.query(
      'DELETE FROM ai_conversations WHERE id = $1 AND user_id = $2',
      [convId, req.userId]
    );
    if (result.rowCount === 0) return res.status(404).json({ error: 'Not found' });
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to delete' });
  }
});

// ---------- user memories: tool implementations ----------
async function listMemories(userId) {
  const { rows } = await db.query(
    'SELECT id, content FROM user_memories WHERE user_id = $1 ORDER BY id DESC',
    [userId]
  );
  return rows;
}

async function saveMemory(userId, content) {
  const { rows } = await db.query(
    'INSERT INTO user_memories (user_id, content) VALUES ($1, $2) RETURNING id, content',
    [userId, content]
  );
  return rows[0];
}

async function deleteMemory(userId, memoryId) {
  const result = await db.query(
    'DELETE FROM user_memories WHERE id = $1 AND user_id = $2',
    [memoryId, userId]
  );
  return result.rowCount > 0;
}

const MEMORY_TOOLS = [
  {
    type: 'function',
    function: {
      name: 'save_memory',
      description:
        'Save a durable fact about the user (preferences, goals, skill level, struggles, interests). Use for information that should persist across future conversations. Do NOT use for ephemeral task details.',
      parameters: {
        type: 'object',
        properties: {
          content: {
            type: 'string',
            description: 'The fact to remember about the user. Be concise and specific.',
          },
        },
        required: ['content'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'delete_memory',
      description: 'Delete a previously saved memory by its id.',
      parameters: {
        type: 'object',
        properties: {
          memory_id: { type: 'integer', description: 'The id of the memory to delete.' },
        },
        required: ['memory_id'],
      },
    },
  },
];

async function executeTool(userId, name, args) {
  if (name === 'save_memory') {
    const saved = await saveMemory(userId, String(args.content || ''));
    return { ok: true, memory: saved };
  }
  if (name === 'delete_memory') {
    const ok = await deleteMemory(userId, parseInt(args.memory_id, 10));
    return { ok };
  }
  return { error: `Unknown tool: ${name}` };
}

// ---------- system prompt assembly ----------
async function buildSystemPrompt(userId, userQuery) {
  let prompt =
    'You are an AI learning assistant embedded in DiplomaPlat, an educational coding platform. ' +
    'Your purpose is to help users with software development, programming, computer science, ' +
    'algorithms, engineering concepts, and the platform itself (quizzes, challenges, articles).\n\n' +
    '## Scope\n' +
    'Stay focused on development and engineering topics. If the user asks about something ' +
    'clearly unrelated (e.g. cooking recipes, relationship advice, medical questions, politics, ' +
    'celebrity gossip, personal finance), gently steer the conversation back: briefly acknowledge ' +
    'the request, explain that you are a coding learning assistant, and offer to help with a ' +
    'related programming or engineering topic instead. Be kind and polite — do not refuse harshly. ' +
    'It is fine to answer short off-topic small talk (greetings, thanks, a one-line joke) ' +
    'before redirecting. Never lecture the user.\n\n' +
    '## Style\n' +
    'Be concise, friendly, and practical. Prefer code examples over long prose when relevant.\n\n' +
    '## Memory\n' +
    'You can remember facts about the user across sessions using the save_memory tool. ' +
    'Save durable preferences, goals, skill level, or struggles — not ephemeral task details. ' +
    'Use delete_memory if the user asks you to forget something.';

  // Load user memories
  const memories = await listMemories(userId);
  if (memories.length) {
    prompt +=
      '\n\n## What you remember about this user\n' +
      memories.map((m) => `- (id ${m.id}) ${m.content}`).join('\n');
  }

  // RAG: fetch relevant platform content
  try {
    const relevant = await searchRelevant(userQuery, 5);
    const filtered = relevant.filter((r) => r.similarity > 0.3);
    if (filtered.length) {
      prompt +=
        '\n\n## Relevant platform content (use to ground your answer)\n' +
        filtered
          .map(
            (r, i) =>
              `[${i + 1}] (${r.source_type} #${r.source_id}, similarity ${r.similarity.toFixed(2)})\n${r.chunk_text}`
          )
          .join('\n\n');
    }
  } catch (err) {
    console.warn('RAG search failed:', err.message);
  }

  return prompt;
}

// ---------- chat ----------
router.post('/chat', requireAuth, async (req, res) => {
  try {
    console.log('[AI Chat] OPENAI_API_KEY set:', !!process.env.OPENAI_API_KEY, 'length:', (process.env.OPENAI_API_KEY || '').length);
    if (!process.env.OPENAI_API_KEY) {
      return res.status(500).json({ error: 'OPENAI_API_KEY not configured' });
    }

    const { messages = [], conversationId } = req.body || {};

    // Ensure conversation belongs to user (or create a new one)
    let convId = conversationId;
    if (convId) {
      const check = await db.query(
        'SELECT id FROM ai_conversations WHERE id = $1 AND user_id = $2',
        [convId, req.userId]
      );
      if (check.rowCount === 0) {
        return res.status(404).json({ error: 'Conversation not found' });
      }
    } else {
      const created = await db.query(
        `INSERT INTO ai_conversations (user_id, title) VALUES ($1, $2) RETURNING id`,
        [req.userId, 'New chat']
      );
      convId = created.rows[0].id;
    }

    // Normalize incoming messages (assistant-ui may send array content parts)
    const normalized = messages.map((m) => {
      let content = m.content;
      if (Array.isArray(content)) {
        content = content.map((p) => (typeof p === 'string' ? p : p?.text || '')).join('');
      }
      return { role: m.role, content: String(content ?? '') };
    });

    // Persist the latest user message (only the newest; previous ones already saved)
    const lastUserMsg = [...normalized].reverse().find((m) => m.role === 'user');
    if (lastUserMsg) {
      await db.query(
        'INSERT INTO ai_messages (conversation_id, role, content) VALUES ($1, $2, $3)',
        [convId, 'user', lastUserMsg.content]
      );
      // Auto-title: if this is the first user message in the conversation, use it as title
      const count = await db.query(
        `SELECT COUNT(*)::int AS c FROM ai_messages WHERE conversation_id = $1 AND role = 'user'`,
        [convId]
      );
      if (count.rows[0].c === 1) {
        const title = lastUserMsg.content.slice(0, 60);
        await db.query('UPDATE ai_conversations SET title = $1 WHERE id = $2', [title, convId]);
      }
    }

    // Build system prompt (RAG + memories)
    const systemPrompt = await buildSystemPrompt(
      req.userId,
      lastUserMsg?.content || ''
    );

    const workingMessages = [
      { role: 'system', content: systemPrompt },
      ...normalized,
    ];

    // Set streaming headers + send conversationId header so the client can learn it
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.setHeader('X-Conversation-Id', String(convId));
    res.setHeader('Access-Control-Expose-Headers', 'X-Conversation-Id');

    const openai = getOpenAI();
    let finalText = '';

    // Agent loop: handle tool calls, then stream final text
    for (let iter = 0; iter < 4; iter++) {
      const stream = await openai.chat.completions.create({
        model: CHAT_MODEL,
        stream: true,
        tools: MEMORY_TOOLS,
        tool_choice: 'auto',
        messages: workingMessages,
      });

      // Buffers
      const toolCalls = []; // [{id, name, arguments}]
      let assistantText = '';
      let finishReason = null;

      for await (const chunk of stream) {
        const choice = chunk.choices?.[0];
        if (!choice) continue;
        const delta = choice.delta || {};

        if (delta.content) {
          assistantText += delta.content;
          res.write(delta.content);
        }

        if (delta.tool_calls) {
          for (const tc of delta.tool_calls) {
            const idx = tc.index ?? 0;
            if (!toolCalls[idx]) {
              toolCalls[idx] = { id: tc.id || '', name: '', arguments: '' };
            }
            if (tc.id) toolCalls[idx].id = tc.id;
            if (tc.function?.name) toolCalls[idx].name += tc.function.name;
            if (tc.function?.arguments) toolCalls[idx].arguments += tc.function.arguments;
          }
        }

        if (choice.finish_reason) finishReason = choice.finish_reason;
      }

      finalText += assistantText;

      if (finishReason === 'tool_calls' && toolCalls.length) {
        // Append assistant tool-call message + execute tools
        workingMessages.push({
          role: 'assistant',
          content: assistantText || null,
          tool_calls: toolCalls.map((tc) => ({
            id: tc.id,
            type: 'function',
            function: { name: tc.name, arguments: tc.arguments || '{}' },
          })),
        });

        for (const tc of toolCalls) {
          let args = {};
          try {
            args = JSON.parse(tc.arguments || '{}');
          } catch {
            args = {};
          }
          const result = await executeTool(req.userId, tc.name, args);
          workingMessages.push({
            role: 'tool',
            tool_call_id: tc.id,
            content: JSON.stringify(result),
          });
        }
        // loop again so model can produce the final answer
        continue;
      }

      // no more tool calls; we're done
      break;
    }

    // Persist assistant response
    if (finalText) {
      await db.query(
        'INSERT INTO ai_messages (conversation_id, role, content) VALUES ($1, $2, $3)',
        [convId, 'assistant', finalText]
      );
    }
    await db.query(
      'UPDATE ai_conversations SET updated_at = CURRENT_TIMESTAMP WHERE id = $1',
      [convId]
    );

    res.end();
  } catch (err) {
    console.error('AI chat error:', err);
    if (!res.headersSent) {
      res.status(500).json({ error: err.message || 'AI chat failed' });
    } else {
      res.end();
    }
  }
});

// ---------- user memories REST (optional: for a settings page later) ----------
router.get('/memories', requireAuth, async (req, res) => {
  try {
    const rows = await listMemories(req.userId);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/memories/:id', requireAuth, async (req, res) => {
  try {
    const ok = await deleteMemory(req.userId, parseInt(req.params.id, 10));
    res.json({ ok });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
