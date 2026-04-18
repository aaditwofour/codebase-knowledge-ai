function classifyIntent(question) {
  const q = question.toLowerCase().trim();
  let intent = 'GENERAL';

  if (/^(where|find|locate|which file)/.test(q)) intent = 'FIND_ENTITY';
  else if (/(how does|explain|flow|trace|walk me through)/.test(q)) intent = 'EXPLAIN_FLOW';
  else if (/(what calls|who uses|callers of|references to)/.test(q)) intent = 'LIST_CALLERS';
  else if (/(what does|purpose of|summarize|overview of)/.test(q)) intent = 'SUMMARIZE_MODULE';

  // Extract identifier-like tokens (camelCase, PascalCase, snake_case) and quoted strings
  const entities = [];
  const quoted = question.match(/"([^"]+)"|'([^']+)'/g);
  if (quoted) entities.push(...quoted.map(s => s.replace(/^["']|["']$/g, '')));
  const idents = question.match(/\b[a-z][a-zA-Z0-9_]*[A-Z][a-zA-Z0-9_]*\b|\b[A-Z][a-zA-Z0-9_]+\b/g);
  if (idents) entities.push(...idents);

  return { intent, entities: [...new Set(entities)] };
}

module.exports = { classifyIntent };
