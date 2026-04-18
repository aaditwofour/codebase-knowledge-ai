const repoWiki = require('../db/repoWiki');
const codeGraph = require('../db/codeGraph');

function cosineSimilarity(a, b) {
  if (!a || !b || a.length !== b.length) return 0;
  let dot = 0, magA = 0, magB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    magA += a[i] * a[i];
    magB += b[i] * b[i];
  }
  if (magA === 0 || magB === 0) return 0;
  return dot / (Math.sqrt(magA) * Math.sqrt(magB));
}

async function retrieve(question, intentInfo, ollama, embedModel, repoDb, graphDb) {
  const queryVec = await ollama.embed(question, embedModel);

  const allEmb = repoWiki.getAllEmbeddings(repoDb);
  const scored = allEmb.map(e => ({
    entityId: e.entityId,
    score: cosineSimilarity(queryVec, e.vector)
  })).sort((a, b) => b.score - a.score);

  const top = scored.slice(0, 10);
  const candidateIds = new Set(top.map(t => t.entityId));

  // Graph expansion
  if (intentInfo.intent === 'EXPLAIN_FLOW' || intentInfo.intent === 'LIST_CALLERS') {
    for (const name of intentInfo.entities) {
      const nodes = codeGraph.findNodesByLabel(graphDb, name);
      for (const n of nodes) {
        if (n.entityId) candidateIds.add(n.entityId);
        const walked = codeGraph.bfs(graphDb, n.id, 4);
        for (const w of walked) if (w.entityId) candidateIds.add(w.entityId);
      }
    }
  }

  // Fetch full data
  const results = [];
  for (const id of candidateIds) {
    const ctx = repoWiki.getEntityWithContext(repoDb, id);
    if (!ctx) continue;
    const scoreEntry = scored.find(s => s.entityId === id);
    results.push({ ...ctx, score: scoreEntry ? scoreEntry.score : 0 });
  }
  results.sort((a, b) => b.score - a.score);
  return results.slice(0, 8);
}

module.exports = { retrieve, cosineSimilarity };
