const Fastify = require('fastify');
const { loadConfig } = require('../utils/config');
const { createClient } = require('../utils/ollama');
const repoWiki = require('../db/repoWiki');
const codeGraph = require('../db/codeGraph');
const { classifyIntent } = require('../query/nlParser');
const { retrieve } = require('../query/retriever');
const { answer } = require('../query/answerer');

async function start() {
  const config = loadConfig();
  const ollama = createClient(config.ollama.host);
  const repoDb = repoWiki.open(config._cwd);
  const graphDb = codeGraph.open(config._cwd);

  const app = Fastify({ logger: false });

  app.get('/health', async () => ({ ok: true }));

  app.post('/ask', async (req) => {
    const { question } = req.body || {};
    if (!question) return { error: 'question required' };
    const intentInfo = classifyIntent(question);
    const retrieved = await retrieve(question, intentInfo, ollama, config.ollama.embedModel, repoDb, graphDb);
    return await answer(question, intentInfo, retrieved, ollama, config.ollama.chatModel);
  });

  app.get('/search', async (req) => {
    const { name, type } = req.query;
    if (!name) return { error: 'name required' };
    return { results: repoWiki.searchByName(repoDb, name, type) };
  });

  const port = config.api.port || 3747;
  await app.listen({ port, host: '0.0.0.0' });
  console.log(`Codebase Knowledge AI API running on http://localhost:${port}`);
}

module.exports = { start };
