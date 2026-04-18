const fs = require('fs');
const path = require('path');

const DEFAULT_CONFIG = {
  include: ['**/*.js', '**/*.jsx', '**/*.ts', '**/*.tsx'],
  exclude: ['node_modules/**', 'dist/**', 'build/**', '.ckaidb/**', 'coverage/**'],
  ollama: {
    host: 'http://127.0.0.1:11434',
    chatModel: 'llama3',
    embedModel: 'nomic-embed-text'
  },
  indexing: { batchSize: 10, maxSnippetLines: 40 },
  api: { port: 3001 }
};

function loadConfig(cwd = process.cwd()) {
  const configPath = path.join(cwd, 'ckai.config.json');
  if (!fs.existsSync(configPath)) return { ...DEFAULT_CONFIG, _cwd: cwd };
  const user = JSON.parse(fs.readFileSync(configPath, 'utf8'));
  return deepMerge(DEFAULT_CONFIG, user, { _cwd: cwd });
}

function writeDefaultConfig(cwd = process.cwd()) {
  const configPath = path.join(cwd, 'ckai.config.json');
  if (!fs.existsSync(configPath)) {
    fs.writeFileSync(configPath, JSON.stringify(DEFAULT_CONFIG, null, 2));
  }
  return configPath;
}

function deepMerge(...objs) {
  const result = {};
  for (const obj of objs) {
    for (const [k, v] of Object.entries(obj || {})) {
      if (v && typeof v === 'object' && !Array.isArray(v)) {
        result[k] = deepMerge(result[k] || {}, v);
      } else {
        result[k] = v;
      }
    }
  }
  return result;
}

module.exports = { loadConfig, writeDefaultConfig, DEFAULT_CONFIG };
