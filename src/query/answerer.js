function buildContext(entities, maxChars = 4000) {
  let out = 'CODEBASE CONTEXT:\n';
  for (const e of entities) {
    const block = `\nFile: ${e.relativePath} (line ${e.startLine}-${e.endLine})\nEntity: ${e.name} [${e.type}]\nSummary: ${e.summary || '(no summary)'}\nSource:\n${(e.sourceSnippet || '').split('\n').slice(0, 12).join('\n')}\n`;
    if (out.length + block.length > maxChars) break;
    out += block;
  }
  return out;
}

async function answer(question, intentInfo, retrieved, ollama, chatModel) {
  const context = buildContext(retrieved);
  const prompt = `You are a senior engineer helping answer questions about a codebase.
Use ONLY the context below. Cite file paths and line numbers when possible.
If the context is insufficient, say so.

QUESTION: ${question}

${context}

Answer concisely. Then, if relevant, list key references as "file:line — entityName".`;

  let text = '';
  try {
    text = await ollama.chat(prompt, chatModel);
  } catch (e) {
    text = `(LLM error: ${e.message}) Based on retrieval, top candidates are listed below.`;
  }

  const citations = retrieved.slice(0, 6).map(e => ({
    file: e.relativePath, line: e.startLine, entity: e.name, type: e.type
  }));

  const confidence = retrieved.length === 0 ? 'low'
                   : retrieved[0].score > 0.7 ? 'high'
                   : retrieved[0].score > 0.45 ? 'medium' : 'low';

  return { answer: text.trim(), citations, intent: intentInfo.intent, confidence };
}

module.exports = { answer, buildContext };
