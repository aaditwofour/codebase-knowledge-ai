const path = require('path');
const fs = require('fs');
const codeGraph = require('../db/codeGraph');

function resolveImport(fromFile, importPath, projectRoot) {
  if (!importPath.startsWith('.') && !importPath.startsWith('/')) return null; // external
  const baseDir = path.dirname(fromFile);
  const candidate = path.resolve(baseDir, importPath);
  const exts = ['', '.js', '.jsx', '.ts', '.tsx', '/index.js', '/index.ts', '/index.jsx', '/index.tsx'];
  for (const ext of exts) {
    const full = candidate + ext;
    if (fs.existsSync(full) && fs.statSync(full).isFile()) return full;
  }
  return null;
}

function buildForFile(graphDb, repoDb, fileRecord, fileId, parseResult) {
  // Create file node
  const fileNode = codeGraph.getOrCreateNode(graphDb, {
    entityId: null, nodeType: 'file', label: fileRecord.relativePath
  });

  // Create entity nodes
  const entityRows = repoDb.prepare('SELECT id, name, type FROM entities WHERE fileId = ?').all(fileId);
  const entityNodeIds = new Map(); // name -> nodeId
  for (const ent of entityRows) {
    const nid = codeGraph.getOrCreateNode(graphDb, {
      entityId: ent.id, nodeType: ent.type, label: ent.name
    });
    entityNodeIds.set(ent.name, nid);
    codeGraph.addEdge(graphDb, fileNode, nid, 'CONTAINS');
  }

  // IMPORTS edges
  for (const imp of parseResult.imports) {
    const resolved = resolveImport(fileRecord.path, imp.source);
    if (!resolved) continue;
    const targetFile = repoDb.prepare('SELECT relativePath FROM files WHERE path = ?').get(resolved);
    if (!targetFile) continue;
    const targetNode = codeGraph.getOrCreateNode(graphDb, {
      entityId: null, nodeType: 'file', label: targetFile.relativePath
    });
    codeGraph.addEdge(graphDb, fileNode, targetNode, 'IMPORTS');
  }

  // CALLS edges (file-level → called entity)
  for (const call of parseResult.calls) {
    const target = repoDb.prepare(
      'SELECT id FROM entities WHERE name = ? AND type IN (?,?,?,?) LIMIT 1'
    ).get(call.callee, 'function', 'method', 'arrow', 'const');
    if (!target) continue;
    const targetNode = codeGraph.getOrCreateNode(graphDb, {
      entityId: target.id, nodeType: 'function', label: call.callee
    });
    // Attribute the call to the enclosing entity if possible
    let fromNode = fileNode;
    for (const ent of entityRows) {
      const row = repoDb.prepare('SELECT startLine, endLine FROM entities WHERE id = ?').get(ent.id);
      if (row && call.line >= row.startLine && call.line <= row.endLine) {
        fromNode = entityNodeIds.get(ent.name) || fileNode;
      }
    }
    codeGraph.addEdge(graphDb, fromNode, targetNode, 'CALLS');
  }

  // EXTENDS / IMPLEMENTS
  for (const cls of parseResult.classes) {
    const classNode = entityNodeIds.get(cls.name);
    if (!classNode) continue;
    if (cls.extends) {
      const target = repoDb.prepare('SELECT id FROM entities WHERE name = ? AND type = ? LIMIT 1')
        .get(cls.extends, 'class');
      const targetNode = codeGraph.getOrCreateNode(graphDb, {
        entityId: target ? target.id : null, nodeType: 'class', label: cls.extends
      });
      codeGraph.addEdge(graphDb, classNode, targetNode, 'EXTENDS');
    }
    for (const impl of cls.implements || []) {
      const targetNode = codeGraph.getOrCreateNode(graphDb, {
        entityId: null, nodeType: 'interface', label: impl
      });
      codeGraph.addEdge(graphDb, classNode, targetNode, 'IMPLEMENTS');
    }
  }
}

module.exports = { buildForFile, resolveImport };
