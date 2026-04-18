const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

function open(cwd) {
  const dir = path.join(cwd, '.ckaidb');
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const db = new Database(path.join(dir, 'repoWiki.db'));
  db.pragma('journal_mode = WAL');
  initSchema(db);
  return db;
}

function initSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS files (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      path TEXT UNIQUE,
      relativePath TEXT,
      language TEXT,
      size INTEGER,
      lastModified INTEGER,
      hash TEXT,
      indexedAt INTEGER
    );
    CREATE TABLE IF NOT EXISTS entities (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      fileId INTEGER REFERENCES files(id) ON DELETE CASCADE,
      type TEXT,
      name TEXT,
      startLine INTEGER,
      endLine INTEGER,
      isExported INTEGER DEFAULT 0,
      sourceSnippet TEXT
    );
    CREATE TABLE IF NOT EXISTS summaries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      entityId INTEGER REFERENCES entities(id) ON DELETE CASCADE,
      summary TEXT,
      tags TEXT,
      generatedAt INTEGER
    );
    CREATE TABLE IF NOT EXISTS embeddings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      entityId INTEGER REFERENCES entities(id) ON DELETE CASCADE,
      vector TEXT,
      dimensions INTEGER
    );
    CREATE INDEX IF NOT EXISTS idx_entities_file ON entities(fileId);
    CREATE INDEX IF NOT EXISTS idx_entities_name ON entities(name);
    CREATE INDEX IF NOT EXISTS idx_summaries_entity ON summaries(entityId);
    CREATE INDEX IF NOT EXISTS idx_embeddings_entity ON embeddings(entityId);
  `);
}

function upsertFile(db, file) {
  const existing = db.prepare('SELECT id, hash FROM files WHERE path = ?').get(file.path);
  if (existing) {
    db.prepare(`UPDATE files SET relativePath=?, language=?, size=?, lastModified=?, hash=?, indexedAt=? WHERE id=?`)
      .run(file.relativePath, file.language, file.size, file.lastModified, file.hash, Date.now(), existing.id);
    return { id: existing.id, changed: existing.hash !== file.hash };
  }
  const info = db.prepare(`INSERT INTO files (path, relativePath, language, size, lastModified, hash, indexedAt)
                           VALUES (?, ?, ?, ?, ?, ?, ?)`)
    .run(file.path, file.relativePath, file.language, file.size, file.lastModified, file.hash, Date.now());
  return { id: info.lastInsertRowid, changed: true };
}

function deleteEntitiesForFile(db, fileId) {
  const ents = db.prepare('SELECT id FROM entities WHERE fileId = ?').all(fileId);
  const delSum = db.prepare('DELETE FROM summaries WHERE entityId = ?');
  const delEmb = db.prepare('DELETE FROM embeddings WHERE entityId = ?');
  for (const e of ents) { delSum.run(e.id); delEmb.run(e.id); }
  db.prepare('DELETE FROM entities WHERE fileId = ?').run(fileId);
}

function insertEntity(db, entity) {
  const info = db.prepare(`INSERT INTO entities (fileId, type, name, startLine, endLine, isExported, sourceSnippet)
                           VALUES (?, ?, ?, ?, ?, ?, ?)`)
    .run(entity.fileId, entity.type, entity.name, entity.startLine, entity.endLine,
         entity.isExported ? 1 : 0, entity.sourceSnippet);
  return info.lastInsertRowid;
}

function insertSummary(db, entityId, summary, tags) {
  db.prepare(`INSERT INTO summaries (entityId, summary, tags, generatedAt) VALUES (?, ?, ?, ?)`)
    .run(entityId, summary, JSON.stringify(tags || []), Date.now());
}

function insertEmbedding(db, entityId, vector) {
  db.prepare(`INSERT INTO embeddings (entityId, vector, dimensions) VALUES (?, ?, ?)`)
    .run(entityId, JSON.stringify(vector), vector.length);
}

function getAllEmbeddings(db) {
  return db.prepare('SELECT entityId, vector FROM embeddings').all()
    .map(r => ({ entityId: r.entityId, vector: JSON.parse(r.vector) }));
}

function getEntityWithContext(db, entityId) {
  return db.prepare(`
    SELECT e.id, e.type, e.name, e.startLine, e.endLine, e.isExported, e.sourceSnippet,
           f.path, f.relativePath, f.language,
           s.summary, s.tags
    FROM entities e
    JOIN files f ON f.id = e.fileId
    LEFT JOIN summaries s ON s.entityId = e.id
    WHERE e.id = ?
  `).get(entityId);
}

function searchByName(db, namePattern, type) {
  const sql = `SELECT e.id, e.name, e.type, e.startLine, f.relativePath
               FROM entities e JOIN files f ON f.id = e.fileId
               WHERE e.name LIKE ? ${type ? 'AND e.type = ?' : ''}
               LIMIT 100`;
  const params = type ? [`%${namePattern}%`, type] : [`%${namePattern}%`];
  return db.prepare(sql).all(...params);
}

function findEntitiesInDir(db, dirRelPath) {
  return db.prepare(`
    SELECT e.id, e.name, e.type, s.summary
    FROM entities e JOIN files f ON f.id = e.fileId
    LEFT JOIN summaries s ON s.entityId = e.id
    WHERE f.relativePath LIKE ?
  `).all(`${dirRelPath}%`);
}

function getFileByPath(db, absPath) {
  return db.prepare('SELECT * FROM files WHERE path = ?').get(absPath);
}

module.exports = {
  open, upsertFile, deleteEntitiesForFile, insertEntity,
  insertSummary, insertEmbedding, getAllEmbeddings,
  getEntityWithContext, searchByName, findEntitiesInDir, getFileByPath
};
