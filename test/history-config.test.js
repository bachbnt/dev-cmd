// Copyright (c) 2026 bachbnt

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { VERSION } = require('../src/config');
const { version } = require('../package.json');
const {
  createHistoryEntry,
  getHistoryDisplay,
  readHistory,
  saveHistory,
} = require('../src/commands/history');
const { rebuildHistoryCommands } = require('../src/cli');
const { buildNotificationCommand } = require('../src/runtime/execute');
const { spawnSyncProcess } = require('../src/runner/spawn');
const { getPaths } = require('../src/config/paths');
const { tempHome, writeFile } = require('./helpers');

function cliFixture() {
  const { home, env } = tempHome();
  const paths = getPaths(home);
  const cli = (...args) => {
    const result = spawnSyncProcess(process.execPath, [path.join(__dirname, '..', 'dev'), ...args], {
      cwd: home, env, encoding: 'utf8',
    });
    assert.equal(result.status, 0, result.stderr || result.stdout);
    return result.stdout;
  };
  return { paths, cli };
}

test('dry runs preview trust, config and history without changing user files', () => {
  const { paths, cli } = cliFixture();
  writeFile(path.join(paths.homeDir, '.devcmd.json'), { lifecycle: { run: [{ type: 'run', executable: 'node', args: ['app.js'] }] } });
  writeFile(paths.historyFile, [{ command: 'test' }]);
  writeFile(paths.configFile, { packageManager: 'npm' });
  assert.match(cli('trust', '--yes', '--dry-run'), /app\.js/);
  assert.equal(fs.existsSync(paths.trustFile), false);
  assert.match(cli('config', 'set', 'packageManager', 'pnpm', '--dry-run'), /pnpm/);
  assert.deepEqual(JSON.parse(fs.readFileSync(paths.configFile, 'utf8')), { packageManager: 'npm' });
  cli('history', '--clear', '--dry-run');
  assert.deepEqual(readHistory({ file: paths.historyFile }), [{ command: 'test' }]);
});

test('filtered history displays the position used by dev again', () => {
  const { paths, cli } = cliFixture();
  writeFile(paths.historyFile, ['first', 'second'].map((name) =>
    createHistoryEntry({ command: name }, [{ executable: 'node', args: [name + '.js'] }])));
  const output = cli('history', '--search', 'second');
  assert.match(output, /2\. node second\.js/);
  assert.doesNotMatch(output, /first\.js/);
  assert.match(cli('again', '2', '--dry-run'), /second\.js/);
});

test('version is sourced from package.json', () => {
  assert.equal(VERSION, version);
});

test('history stores structured commands and reads them back', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'devcmd-test-'));
  const file = path.join(directory, 'history.json');
  const commands = [{ executable: 'npm', args: ['create', 'vite@latest', 'app'] }];
  const entry = createHistoryEntry({ command: 'react', target: 'app' }, commands);
  saveHistory(entry, { file });
  const history = readHistory({ file });
  assert.deepEqual(history[0].commands, commands);
  assert.equal(getHistoryDisplay(history[0]), 'npm create vite@latest app');
});

test('legacy structured metadata can be rebuilt without executing its shell string', () => {
  const commands = rebuildHistoryCommands({
    command: 'react',
    target: 'legacy-app',
    options: { packageManager: 'npm', typescript: true, git: false },
    commandLine: 'unsafe legacy shell text',
  });
  assert.deepEqual(commands, [
    {
      executable: 'npm',
      args: [
        'create',
        'vite@latest',
        'legacy-app',
        '--',
        '--template',
        'react-ts',
        '--no-interactive',
      ],
    },
    { executable: 'npm', args: ['install'], cwd: 'legacy-app' },
  ]);
});

test('legacy shell-only history is refused', () => {
  assert.throws(
    () => rebuildHistoryCommands({ commandLine: 'echo unsafe && rm -rf something' }),
    /cannot be replayed safely/
  );
});

test('macOS notification passes untrusted text as an osascript argument', () => {
  const message = 'dev build "quoted" \\ text';
  const command = buildNotificationCommand(message, 'darwin');
  assert.equal(command.executable, 'osascript');
  assert.equal(command.args.at(-1), message);
  assert.equal(command.args.slice(0, -1).some((arg) => arg.includes(message)), false);
});
