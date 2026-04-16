// One-time script: embed all articles into ai_embeddings.
// Usage: node server/scripts/ingestEmbeddings.js
require('dotenv').config();
const db = require('../db');
const { upsertEmbeddingsForSource } = require('../services/embeddings');

async function main() {
  if (!process.env.OPENAI_API_KEY) {
    console.error('OPENAI_API_KEY is not set.');
    process.exit(1);
  }

  console.log('Fetching articles...');
  const { rows: articles } = await db.query(
    `SELECT id,
            COALESCE(title_en, title) AS title,
            COALESCE(content_en, content) AS content,
            COALESCE(description_en, description) AS description
       FROM articles`
  );
  console.log(`Found ${articles.length} articles.`);

  let total = 0;
  for (const a of articles) {
    const text = [a.title, a.description, a.content].filter(Boolean).join('\n\n');
    if (!text.trim()) continue;
    try {
      const n = await upsertEmbeddingsForSource('article', a.id, text);
      total += n;
      console.log(`  - article ${a.id} "${a.title}" -> ${n} chunks`);
    } catch (err) {
      console.error(`  ! failed article ${a.id}:`, err.message);
    }
  }

  console.log(`Done. Embedded ${total} chunks from ${articles.length} articles.`);
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
