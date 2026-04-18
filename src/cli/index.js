#!/usr/bin/env node
const { Command } = require('commander');
const chalk = require('chalk');
const cliProgress = require('cli-progress');
const fs = require('fs');
const path = require('path');
const chokidar = require('chokidar');

const { loadConfig, writeDefaultConfig } = require('../utils/config');
const { createClient } = require('../utils/ollama');
const logger = require('../utils/logger');
const repoWiki = require('../db/repoWiki');
const codeGraph = require('../db/codeGraph');
const reader = require('../indexer/reader');
const parser = require('../indexer/parser');
const curator = require('../indexer/curator');
const graphBuilder = require('../indexer/graph');
const { classifyIntent } = require('../query/nlParser');
const { retrieve } = require('../query/retriever');
const { answer } = require('../query/answerer');

const program = new Command();
program.name('ckai').description('Codebase Knowledge AI — local LLM-powered codebase Q&A').version('1.0.0');

// ---------- init ----------
program.command('init').description('Initialize ckai in the current directory').action(async () => {
  const cwd = process.cwd();
  const config = loadConfig(cwd);
  const ollama = createClient(config.ollama.host);
  try {
    await ollama.checkRunning();
    logger.success(`Ollama reachable at ${config.ollama.host}`);
    await ollama.checkModel(config.ollama.chatModel);
    logger.success(`Chat model '${config.ollama.chatModel}' available`);
    await ollama.checkModel(config.ollama.embedModel);
    logger.success(`Embed model '${config.ollama.embedModel}' available`);
  } catch (e) {
    logger.error(e.message);
    process.exit(1);
  }

  const dbDir = path.join(cwd, '.ckaidb');
  if (!fs.existsSync(dbDir)) fs.mkdirSync(dbDir, { recursive: true });
  const cfgPath = writeDefaultConfig(cwd);

  const giPath = path.join(cwd, '.gitignore');
  const gi = fs.existsSync(giPath) ? fs.readFileSync(giPath, 'utf8') : '';
  if (!gi.split('\n').some(l => l.trim() === '.ckaidb/' || l.trim() === '.ckaidb')) {
    fs.writeFileSync(giPath, gi + (gi.endsWith('\n') || gi === '' ? '' : '\n') + '.ckaidb/\n');
  }

  logger.success(`Initialized ckai`);
  console.log(`  config:   ${cfgPath}`);
  console.log(`  database: ${dbDir}`);
  console.log(chalk.cyan(`\nNext: ckai index .`));
});

// ---------- index ----------
async function runIndexOnce(cwd) {
  const config = loadConfig(cwd);
  const ollama = createClient(config.ollama.host);
  await ollama.checkRunning();
  const repoDb = repoWiki.open(cwd);
  const graphDb = codeGraph.open(cwd);

  const t0 = Date.now();

  // Stage 1
  console.log(chalk.bold('\nStage 1 — Reading files'));
  const { toProcess, unchanged } = await reader.scanAndDiff(config, repoDb);
  const bar1 = new cliProgress.SingleBar({ format: '  {bar} {value}/{total} files' }, cliProgress.Presets.shades_classic);
  bar1.start(toProcess.length, 0);
  const fileIds = new Map();
  for (const f of toProcess) {
    const { id } = repoWiki.upsertFile(repoDb, f);
    repoWiki.deleteEntitiesForFile(repoDb, id);
    fileIds.set(f.path, id);
    bar1.increment();
  }
  for (const f of unchanged) {
    const existing = repoWiki.getFileByPath(repoDb, f.path);
    if (existing) fileIds.set(f.path, existing.id);
  }
  bar1.stop();
  logger.info(`  ${toProcess.length} new/changed, ${unchanged.length} unchanged`);

  // Stage 2
  console.log(chalk.bold('\nStage 2 — Parsing AST'));
  const bar2 = new cliProgress.SingleBar({ format: '  {bar} {value}/{total} files' }, cliProgress.Presets.shades_classic);
  bar2.start(toProcess.length, 0);
  const parseResults = new Map();
  const entityInserts = [];
  for (const f of toProcess) {
    try {
      const parsed = parser.parseFile(f.path, config.indexing.maxSnippetLines);
      parseResults.set(f.path, parsed);
      const fileId = fileIds.get(f.path);
      for (const ent of parsed.entities) {
        const id = repoWiki.insertEntity(repoDb, { ...ent, fileId });
        entityInserts.push({ id, name: ent.name, type: ent.type, sourceSnippet: ent.sourceSnippet });
      }
    } catch (e) {
      logger.warn(`  skipping parse: ${f.relativePath} (${e.message})`);
    }
    bar2.increment();
  }
  bar2.stop();
  logger.info(`  ${entityInserts.length} entities extracted`);

  // Stage 3
  console.log(chalk.bold('\nStage 3 — Curating with AI'));
  if (entityInserts.length > 0) {
    const bar3 = new cliProgress.SingleBar({ format: '  {bar} {value}/{total} entities' }, cliProgress.Presets.shades_classic);
    bar3.start(entityInserts.length, 0);
    await curator.curate(
      ollama, config.ollama.chatModel, config.ollama.embedModel,
      entityInserts, repoWiki, repoDb, config.indexing.batchSize,
      (done) => bar3.update(done)
    );
    bar3.stop();
  } else {
    logger.info('  nothing to curate');
  }

  // Stage 4
  console.log(chalk.bold('\nStage 4 — Building graph'));
  const bar4 = new cliProgress.SingleBar({ format: '  {bar} {value}/{total} files' }, cliProgress.Presets.shades_classic);
  bar4.start(toProcess.length, 0);
  for (const f of toProcess) {
    try {
      const fileId = fileIds.get(f.path);
      const parsed = parseResults.get(f.path);
      if (parsed) {
        graphBuilder.buildForFile(graphDb, repoDb, f, fileId, parsed);
      }
    } catch (e) {
      logger.warn(`  skipping graph: ${f.relativePath} (${e.message})`);
    }
    bar4.increment();
  }
  bar4.stop();

  const elapsed = ((Date.now() - t0) / 1000).toFixed(1);
  const totalFiles = toProcess.length + unchanged.length;
  const totalEntities = repoDb.prepare('SELECT COUNT(*) AS c FROM entities').get().c;
  logger.success(`Indexed ${totalFiles} files, ${totalEntities} entities in ${elapsed}s`);

  return { config, ollama, repoDb, graphDb };
}

program.command('index [path]')
  .description('Index a codebase')
  .option('--watch', 'Watch for file changes and re-index')
  .action(async (p, opts) => {
    const cwd = p ? path.resolve(p) : process.cwd();
    try {
      const { config, repoDb, graphDb, ollama } = await runIndexOnce(cwd);

      if (opts.watch) {
        console.log(chalk.cyan('\nWatching for changes… (Ctrl-C to exit)'));
        const watcher = chokidar.watch(config.include, {
          cwd, ignored: config.exclude, ignoreInitial: true
        });
        const handle = async (relPath) => {
          const abs = path.join(cwd, relPath);
          if (!fs.existsSync(abs)) return;
          const stat = fs.statSync(abs);
          const { hashFile } = require('../utils/hash');
          const hash = hashFile(abs);
          const record = {
            path: abs, relativePath: relPath,
            language: reader.languageOf(abs), size: stat.size,
            lastModified: stat.mtimeMs, hash
          };
          const { id } = repoWiki.upsertFile(repoDb, record);
          repoWiki.deleteEntitiesForFile(repoDb, id);
          const parsed = parser.parseFile(abs, config.indexing.maxSnippetLines);
          const inserts = [];
          for (const ent of parsed.entities) {
            const eid = repoWiki.insertEntity(repoDb, { ...ent, fileId: id });
            inserts.push({ id: eid, name: ent.name, type: ent.type, sourceSnippet: ent.sourceSnippet });
          }
          await curator.curate(ollama, config.ollama.chatModel, config.ollama.embedModel,
            inserts, repoWiki, repoDb, config.indexing.batchSize);
          graphBuilder.buildForFile(graphDb, repoDb, record, id, parsed);
          console.log(chalk.green(`✓ Re-indexed: ${relPath} (${inserts.length} entities updated)`));
        };
        watcher.on('add', handle).on('change', handle);
      }
    } catch (e) {
      logger.error(e.message);
      process.exit(1);
    }
  });

// ---------- ask ----------
program.command('ask <question>')
  .description('Ask a natural-language question about the codebase')
  .option('--json', 'Output raw JSON')
  .action(async (question, opts) => {
    const cwd = process.cwd();
    const config = loadConfig(cwd);
    const ollama = createClient(config.ollama.host);
    try { await ollama.checkRunning(); }
    catch (e) { logger.error(e.message); process.exit(1); }

    const repoDb = repoWiki.open(cwd);
    const graphDb = codeGraph.open(cwd);
    const intentInfo = classifyIntent(question);
    const retrieved = await retrieve(question, intentInfo, ollama, config.ollama.embedModel, repoDb, graphDb);
    const result = await answer(question, intentInfo, retrieved, ollama, config.ollama.chatModel);

    if (opts.json) {
      console.log(JSON.stringify(result, null, 2));
      return;
    }

    console.log(chalk.bold('\nAnswer:'));
    console.log(chalk.white(result.answer));
    if (result.citations.length) {
      console.log(chalk.bold('\nReferences:'));
      for (const c of result.citations) {
        console.log(chalk.gray('  →'), chalk.cyan(`${c.file}:${c.line}`), chalk.white(`  ${c.entity}() [${c.type}]`));
      }
    }
    console.log(chalk.gray(`\nintent=${result.intent} confidence=${result.confidence}`));
  });

// ---------- search ----------
program.command('search')
  .description('Search entities by name')
  .requiredOption('--name <name>', 'Name pattern')
  .option('--type <type>', 'Filter by type (function|class|method|arrow|const)')
  .action((opts) => {
    const repoDb = repoWiki.open(process.cwd());
    const rows = repoWiki.searchByName(repoDb, opts.name, opts.type);
    if (!rows.length) { console.log(chalk.yellow('No matches')); return; }
    console.log(chalk.bold(`\n${rows.length} match(es):\n`));
    console.log(chalk.gray('name'.padEnd(30) + 'type'.padEnd(12) + 'file:line'));
    console.log(chalk.gray('-'.repeat(80)));
    for (const r of rows) {
      console.log(
        chalk.white(r.name.padEnd(30)) +
        chalk.cyan(r.type.padEnd(12)) +
        chalk.gray(`${r.relativePath}:${r.startLine}`)
      );
    }
  });

// ---------- trace ----------
program.command('trace')
  .description('Trace call graph from an entrypoint')
  .requiredOption('--from <entry>', 'Entrypoint name or label')
  .option('--depth <n>', 'Max depth', '5')
  .action((opts) => {
    const graphDb = codeGraph.open(process.cwd());
    const maxDepth = parseInt(opts.depth, 10);
    const matches = codeGraph.findNodesByLabel(graphDb, opts.from);
    if (!matches.length) { console.log(chalk.yellow(`No node matching "${opts.from}"`)); return; }
    const start = matches[0];
    console.log(chalk.bold(`\n${start.label}`));
    const repoDb = repoWiki.open(process.cwd());

    const printTree = (nodeId, depth, prefix) => {
      if (depth >= maxDepth) return;
      const nbs = codeGraph.neighbors(graphDb, nodeId, ['CALLS', 'IMPORTS']);
      nbs.forEach((n, i) => {
        const last = i === nbs.length - 1;
        let loc = '';
        if (n.entityId) {
          const ctx = repoWiki.getEntityWithContext(repoDb, n.entityId);
          if (ctx) loc = chalk.gray(` ${ctx.relativePath}:${ctx.startLine}`);
        }
        console.log(prefix + (last ? '└── ' : '├── ') + chalk.cyan(`${n.label}()`) + loc);
        printTree(n.id, depth + 1, prefix + (last ? '    ' : '│   '));
      });
    };
    printTree(start.id, 0, '');
  });

// ---------- summarize ----------
program.command('summarize <dirPath>')
  .description('Summarize a module/directory')
  .action(async (dirPath) => {
    const cwd = process.cwd();
    const config = loadConfig(cwd);
    const ollama = createClient(config.ollama.host);
    const repoDb = repoWiki.open(cwd);
    const rel = path.relative(cwd, path.resolve(cwd, dirPath));
    const entities = repoWiki.findEntitiesInDir(repoDb, rel);
    if (!entities.length) { console.log(chalk.yellow('No entities in that directory.')); return; }
    const list = entities
      .filter(e => e.summary)
      .slice(0, 80)
      .map(e => `- ${e.name} [${e.type}]: ${e.summary}`)
      .join('\n');
    const prompt = `Summarize the purpose of this module based on these entity descriptions:\n${list}\n\nGive a 3-5 sentence overview focused on responsibilities and key abstractions.`;
    try {
      const text = await ollama.chat(prompt, config.ollama.chatModel);
      console.log(chalk.bold(`\nModule: ${rel}\n`));
      console.log(text.trim());
    } catch (e) {
      logger.error(`Ollama error: ${e.message}`);
    }
  });

// ---------- serve ----------
program.command('serve').description('Start the REST API server').action(async () => {
  const { start } = require('../api/server');
  try { await start(); }
  catch (e) { logger.error(e.message); process.exit(1); }
});

program.parseAsync(process.argv);
