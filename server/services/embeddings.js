const { getOpenAI } = require('./openaiClient');
const db = require('../db');

const EMBEDDING_MODEL = process.env.OPENAI_EMBEDDING_MODEL || 'text-embedding-3-small';
// text-embedding-3-small -> 1536 dimensions

async function embed(text) {
  const res = await getOpenAI().embeddings.create({
    model: EMBEDDING_MODEL,
    input: text,
  });
  return res.data[0].embedding;
}

// pgvector expects a string like "[0.1,0.2,...]"
function toVectorLiteral(vec) {
  return `[${vec.join(',')}]`;
}

// Split long text into ~500-char chunks on paragraph boundaries
function chunkText(text, maxLen = 800) {
  if (!text) return [];
  const paragraphs = text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  const chunks = [];
  let current = '';
  for (const p of paragraphs) {
    if ((current + '\n\n' + p).length > maxLen && current) {
      chunks.push(current);
      current = p;
    } else {
      current = current ? current + '\n\n' + p : p;
    }
  }
  if (current) chunks.push(current);
  return chunks.length ? chunks : [text.slice(0, maxLen)];
}

async function upsertEmbeddingsForSource(sourceType, sourceId, fullText) {
  await db.query(
    'DELETE FROM ai_embeddings WHERE source_type = $1 AND source_id = $2',
    [sourceType, sourceId]
  );
  const chunks = chunkText(fullText);
  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i];
    const vector = await embed(chunk);
    await db.query(
      `INSERT INTO ai_embeddings (source_type, source_id, chunk_index, chunk_text, embedding)
       VALUES ($1, $2, $3, $4, $5::vector)`,
      [sourceType, sourceId, i, chunk, toVectorLiteral(vector)]
    );
  }
  return chunks.length;
}

async function searchRelevant(query, limit = 5) {
  const vec = await embed(query);
  const { rows } = await db.query(
    `SELECT source_type, source_id, chunk_text,
            1 - (embedding <=> $1::vector) AS similarity
       FROM ai_embeddings
      ORDER BY embedding <=> $1::vector
      LIMIT $2`,
    [toVectorLiteral(vec), limit]
  );
  return rows;
}

module.exports = {
  embed,
  chunkText,
  upsertEmbeddingsForSource,
  searchRelevant,
  toVectorLiteral,
};
