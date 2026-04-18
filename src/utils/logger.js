const chalk = require('chalk');

const levels = { debug: 0, info: 1, warn: 2, error: 3 };
let currentLevel = process.env.CKAI_LOG_LEVEL || 'info';

function log(level, ...args) {
  if (levels[level] < levels[currentLevel]) return;
  const tag = {
    debug: chalk.gray('[debug]'),
    info: chalk.cyan('[info]'),
    warn: chalk.yellow('[warn]'),
    error: chalk.red('[error]')
  }[level];
  console.log(tag, ...args);
}

module.exports = {
  debug: (...a) => log('debug', ...a),
  info: (...a) => log('info', ...a),
  warn: (...a) => log('warn', ...a),
  error: (...a) => log('error', ...a),
  success: (...a) => console.log(chalk.green('✓'), ...a),
  setLevel: (l) => { currentLevel = l; }
};
