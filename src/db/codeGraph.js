const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

function open(cwd) {
  const dir = path.join(cwd, '.ckaidb');
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const db = new Database(path.join(dir, 'codeGraph.db'));
  db.pragma('journal_mode = WAL');
  db.exec(`
    CREATE TABLE IF NOT EXISTS nodes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      entityId INTEGER,
      nodeType TEXT,
      label TEXT
    );
    CREATE TABLE IF NOT EXISTS edges (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      fromNodeId INTEGER REFERENCES nodes(id) ON DELETE CASCADE,
      toNodeId INTEGER REFERENCES nodes(id) ON DELETE CASCADE,
      edgeType TEXT,
      weight REAL DEFAULT 1.0
    );
    CREATE INDEX IF NOT EXISTS idx_nodes_entity ON nodes(entityId);
    CREATE INDEX IF NOT EXISTS idx_edges_from ON edges(fromNodeId);
    CREATE INDEX IF NOT EXISTS idx_edges_to ON edges(toNodeId);
  `);
  return db;
}

function getOrCreateNode(db, { entityId, nodeType, label }) {
  let row;
  if (entityId) {
    row = db.prepare('SELECT id FROM nodes WHERE entityId = ?').get(entityId);
  } else {
    row = db.prepare('SELECT id FROM nodes WHERE nodeType = ? AND label = ? AND entityId IS NULL')
      .get(nodeType, label);
  }
  if (row) return row.id;
  const info = db.prepare('INSERT INTO nodes (entityId, nodeType, label) VALUES (?, ?, ?)')
    .run(entityId || null, nodeType, label);
  return info.lastInsertRowid;
}

function addEdge(db, fromNodeId, toNodeId, edgeType, weight = 1.0) {
  const exists = db.prepare(`SELECT id FROM edges WHERE fromNodeId=? AND toNodeId=? AND edgeType=?`)
    .get(fromNodeId, toNodeId, edgeType);
  if (exists) return exists.id;
  const info = db.prepare('INSERT INTO edges (fromNodeId, toNodeId, edgeType, weight) VALUES (?, ?, ?, ?)')
    .run(fromNodeId, toNodeId, edgeType, weight);
  return info.lastInsertRowid;
}

function neighbors(db, nodeId, edgeTypes = null) {
  const sql = `SELECT e.toNodeId AS id, e.edgeType, n.label, n.nodeType, n.entityId
               FROM edges e JOIN nodes n ON n.id = e.toNodeId
               WHERE e.fromNodeId = ? ${edgeTypes ? `AND e.edgeType IN (${edgeTypes.map(() => '?').join(',')})` : ''}`;
  return db.prepare(sql).all(nodeId, ...(edgeTypes || []));
}

function findNodesByLabel(db, label) {
  return db.prepare('SELECT * FROM nodes WHERE label LIKE ?').all(`%${label}%`);
}

function bfs(db, startNodeId, maxDepth = 4, edgeTypes = null) {
  const visited = new Set([startNodeId]);
  const result = [];
  let frontier = [{ id: startNodeId, depth: 0, parent: null, edgeType: null }];
  while (frontier.length) {
    const next = [];
    for (const node of frontier) {
      if (node.depth >= maxDepth) continue;
      for (const nb of neighbors(db, node.id, edgeTypes)) {
        if (visited.has(nb.id)) continue;
        visited.add(nb.id);
        const entry = { ...nb, depth: node.depth + 1, parent: node.id };
        result.push(entry);
        next.push({ id: nb.id, depth: node.depth + 1, parent: node.id, edgeType: nb.edgeType });
      }
    }
    frontier = next;
  }
  return result;
}

module.exports = { open, getOrCreateNode, addEdge, neighbors, findNodesByLabel, bfs };
