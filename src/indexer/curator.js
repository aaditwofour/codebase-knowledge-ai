const logger = require('../utils/logger');

function stripFences(text) {
  return text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```\s*$/i, '').trim();
}

function tryParseJSON(text) {
  try { return JSON.parse(text); } catch { /* fall through */ }
  const m = text.match(/\[[\s\S]*\]/);
  if (m) {
    try { return JSON.parse(m[0]); } catch { /* nope */ }
  }
  return null;
}

async function summarizeBatch(ollama, model, batch) {
  const input = batch.map(e => ({
    entityId: e.entityId,
    name: e.name,
    type: e.type,
    source: (e.source || '').slice(0, 1200)
  }));

  const prompt = `Analyze these JavaScript/TypeScript code entities and return ONLY a valid JSON array.
No explanation, no markdown, just the raw JSON array.

Each item must have:
- "entityId": (number, copy from input)
- "summary": (string, 1-2 sentences describing what this code does)
- "tags": (array of 3-5 lowercase keyword strings)

Entities:
${JSON.stringify(input, null, 2)}`;

  let response;
  try { response = await ollama.chat(prompt, model); }
  catch (e) { logger.warn(`Ollama chat failed: ${e.message}`); return null; }

  const parsed = tryParseJSON(stripFences(response));
  if (Array.isArray(parsed)) return parsed;

  // Retry once with stricter prompt
  const strict = `Return ONLY a JSON array. No prose. No code fences.
Format: [{"entityId":1,"summary":"...","tags":["a","b"]}, ...]
Data:\n${JSON.stringify(input)}`;
  try {
    response = await ollama.chat(strict, model);
    const parsed2 = tryParseJSON(stripFences(response));
    if (Array.isArray(parsed2)) return parsed2;
  } catch (e) { /* noop */ }

  return null;
}

async function curate(ollama, model, embedModel, entitiesWithIds, repoWiki, db, batchSize = 10, onProgress) {
  let done = 0;
  for (let i = 0; i < entitiesWithIds.length; i += batchSize) {
    const batch = entitiesWithIds.slice(i, i + batchSize);
    const payload = batch.map(e => ({
      entityId: e.id, name: e.name, type: e.type, source: e.sourceSnippet
    }));
    const results = await summarizeBatch(ollama, model, payload);

    for (const e of batch) {
      const match = results && results.find(r => r.entityId === e.id);
      const summary = (match && typeof match.summary === 'string') ? match.summary : '';
      const tags = (match && Array.isArray(match.tags)) ? match.tags.map(String) : [];
      repoWiki.insertSummary(db, e.id, summary, tags);

      try {
        const embedInput = `${e.name} ${e.type} ${summary} ${tags.join(' ')}`.trim();
        const vec = await ollama.embed(embedInput, embedModel);
        if (Array.isArray(vec) && vec.length) repoWiki.insertEmbedding(db, e.id, vec);
      } catch (err) {
        logger.warn(`embed failed for entity ${e.id}: ${err.message}`);
      }

      done++;
      if (onProgress) onProgress(done);
    }
  }
}

module.exports = { curate, summarizeBatch };
