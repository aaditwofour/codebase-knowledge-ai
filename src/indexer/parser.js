const fs = require('fs');
const babelParser = require('@babel/parser');
const traverse = require('@babel/traverse').default;
const logger = require('../utils/logger');

const PARSER_OPTS = {
  sourceType: 'module',
  allowImportExportEverywhere: true,
  allowReturnOutsideFunction: true,
  errorRecovery: true,
  plugins: [
    'typescript', 'jsx', 'decorators-legacy',
    'classProperties', 'classPrivateProperties',
    'importMeta', 'dynamicImport', 'objectRestSpread',
    'optionalChaining', 'nullishCoalescingOperator'
  ]
};

function snippet(source, startLine, endLine, max = 40) {
  const lines = source.split('\n');
  const slice = lines.slice(startLine - 1, endLine);
  return slice.slice(0, max).join('\n');
}

function parseFile(filePath, maxSnippetLines = 40) {
  const source = fs.readFileSync(filePath, 'utf8');
  let ast;
  try {
    ast = babelParser.parse(source, PARSER_OPTS);
  } catch (e) {
    logger.warn(`parse failed: ${filePath}: ${e.message}`);
    return { entities: [], imports: [], calls: [], classes: [] };
  }

  const entities = [];
  const imports = [];
  const calls = [];
  const classes = [];

  const pushEntity = (node, name, type, isExported) => {
    if (!node.loc) return;
    const startLine = node.loc.start.line;
    const endLine = node.loc.end.line;
    entities.push({
      name: name || '<anonymous>',
      type,
      startLine,
      endLine,
      isExported: !!isExported,
      sourceSnippet: snippet(source, startLine, endLine, maxSnippetLines)
    });
  };

  try {
    traverse(ast, {
      ImportDeclaration(p) {
        imports.push({
          source: p.node.source.value,
          specifiers: p.node.specifiers.map(s => s.local && s.local.name).filter(Boolean),
          line: p.node.loc ? p.node.loc.start.line : 0
        });
      },
      FunctionDeclaration(p) {
        const exported = p.parent.type === 'ExportNamedDeclaration' ||
                         p.parent.type === 'ExportDefaultDeclaration';
        pushEntity(p.node, p.node.id && p.node.id.name, 'function', exported);
      },
      ClassDeclaration(p) {
        const exported = p.parent.type === 'ExportNamedDeclaration' ||
                         p.parent.type === 'ExportDefaultDeclaration';
        const name = p.node.id && p.node.id.name;
        pushEntity(p.node, name, 'class', exported);
        if (p.node.superClass && p.node.superClass.name) {
          classes.push({ name, extends: p.node.superClass.name, implements: [] });
        } else {
          const impls = (p.node.implements || []).map(i => i.expression && i.expression.name).filter(Boolean);
          if (impls.length) classes.push({ name, extends: null, implements: impls });
        }
      },
      ClassMethod(p) {
        const name = p.node.key && p.node.key.name;
        pushEntity(p.node, name, 'method', false);
      },
      VariableDeclarator(p) {
        const init = p.node.init;
        if (!init) return;
        if (init.type === 'ArrowFunctionExpression' || init.type === 'FunctionExpression') {
          const name = p.node.id && p.node.id.name;
          const exported = p.parentPath.parent && (
            p.parentPath.parent.type === 'ExportNamedDeclaration' ||
            p.parentPath.parent.type === 'ExportDefaultDeclaration'
          );
          pushEntity(init, name, init.type === 'ArrowFunctionExpression' ? 'arrow' : 'function', exported);
        } else if (p.parentPath && p.parentPath.parent &&
                   (p.parentPath.parent.type === 'ExportNamedDeclaration')) {
          const name = p.node.id && p.node.id.name;
          if (name) pushEntity(init, name, 'const', true);
        }
      },
      CallExpression(p) {
        let calleeName = null;
        if (p.node.callee.type === 'Identifier') calleeName = p.node.callee.name;
        else if (p.node.callee.type === 'MemberExpression' && p.node.callee.property) {
          calleeName = p.node.callee.property.name;
        }
        if (calleeName && p.node.loc) {
          calls.push({ callee: calleeName, line: p.node.loc.start.line });
        }
      }
    });
  } catch (e) {
    logger.warn(`traverse failed: ${filePath}: ${e.message}`);
  }

  return { entities, imports, calls, classes };
}

module.exports = { parseFile };
