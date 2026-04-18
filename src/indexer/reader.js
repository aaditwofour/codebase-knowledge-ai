const fg = require('fast-glob');
const fs = require('fs');
const path = require('path');
const ignore = require('ignore');
const { hashFile } = require('../utils/hash');
const repoWiki = require('../db/repoWiki');

function languageOf(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  return { '.js': 'javascript', '.jsx': 'javascript', '.ts': 'typescript', '.tsx': 'typescript' }[ext] || 'unknown';
}

async function discoverFiles(config) {
  const cwd = config._cwd;
  const ig = ignore();
  const gitignorePath = path.join(cwd, '.gitignore');
  if (fs.existsSync(gitignorePath)) {
    ig.add(fs.readFileSync(gitignorePath, 'utf8'));
  }
  ig.add(config.exclude || []);

  const entries = await fg(config.include, {
    cwd, absolute: true, dot: false, onlyFiles: true, ignore: config.exclude
  });

  return entries.filter(abs => {
    const rel = path.relative(cwd, abs);
    return !ig.ignores(rel);
  });
}

async function scanAndDiff(config, db) {
  const absPaths = await discoverFiles(config);
  const toProcess = [];
  const unchanged = [];
  for (const abs of absPaths) {
    const stat = fs.statSync(abs);
    const hash = hashFile(abs);
    const rel = path.relative(config._cwd, abs);
    const record = {
      path: abs, relativePath: rel, language: languageOf(abs),
      size: stat.size, lastModified: stat.mtimeMs, hash
    };
    const existing = repoWiki.getFileByPath(db, abs);
    if (existing && existing.hash === hash) {
      unchanged.push(record);
    } else {
      toProcess.push(record);
    }
  }
  return { toProcess, unchanged };
}

module.exports = { discoverFiles, scanAndDiff, languageOf };
