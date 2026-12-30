// Copyright (c) 2026 bachbnt

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { buildFrameworkCommands, getFrameworkRequirements } = require('../src/commands/frameworks');
const { validateFrameworkOptions } = require('../src/utils/args');
const {
  buildAndroidCommands,
  buildIOSBootCommands,
  buildIOSShutdownCommands,
} = require('../src/commands/devices');

test('React Vite command uses executable and separate arguments', () => {
  assert.deepEqual(
    buildFrameworkCommands('react', 'web-app', {
      packageManager: 'npm',
      typescript: true,
      git: false,
    }),
    [
      {
        executable: 'npm',
        args: [
          'create',
          'vite@latest',
          'web-app',
          '--',
          '--template',
          'react-ts',
          '--no-interactive',
        ],
      },
      { executable: 'npm', args: ['install'], cwd: 'web-app' },
    ]
  );
});

test('Vite, create-vue, and express-generator scaffolds install dependencies unless skipped', () => {
  const installs = (command, options) => buildFrameworkCommands(command, 'app', { git: false, ...options })
    .filter((item) => item.args[0] === 'install');
  assert.deepEqual(installs('react', { packageManager: 'pnpm' }), [
    { executable: 'pnpm', args: ['install'], cwd: 'app' },
  ]);
  assert.deepEqual(installs('vue', { packageManager: 'yarn' }), [
    { executable: 'yarn', args: ['install'], cwd: 'app' },
  ]);
  assert.deepEqual(installs('express', {}), [{ executable: 'npm', args: ['install'], cwd: 'app' }]);
  for (const command of ['react', 'vue', 'express']) {
    assert.deepEqual(installs(command, { noInstall: true }), [], `${command} --no-install`);
  }
});

test('dependencies are installed before Git initialization', () => {
  for (const command of ['react', 'vue', 'express']) {
    const names = buildFrameworkCommands(command, 'app', { git: true }).map((item) => item.args[0]);
    assert.ok(names.indexOf('install') > 0, `${command} installs after scaffolding`);
    assert.ok(names.indexOf('install') < names.indexOf('-C'), `${command} installs before git init`);
  }
});

test('framework Git initialization is a separate process', () => {
  assert.deepEqual(buildFrameworkCommands('express', 'api', { git: true }), [
    { executable: 'npx', args: ['express-generator@latest', 'api', '--no-view'] },
    { executable: 'npm', args: ['install'], cwd: 'api' },
    { executable: 'git', args: ['-C', 'api', 'init'] },
  ]);
});

test('React Native defaults to Expo and Community CLI stays explicit', () => {
  assert.deepEqual(
    buildFrameworkCommands('react_native', 'mobile', {
      packageManager: 'pnpm',
      typescript: false,
      git: false,
    }),
    [
      {
        executable: 'pnpm',
        args: ['create', 'expo-app', 'mobile', '--template', 'blank', '--yes'],
      },
    ]
  );
  assert.deepEqual(
    buildFrameworkCommands('react_native_cli', 'NativeApp', {
      packageManager: 'yarn',
      git: false,
    }),
    [
      {
        executable: 'npx',
        args: [
          '@react-native-community/cli@latest',
          'init',
          'NativeApp',
          '--pm',
          'yarn',
          '--skip-git-init',
        ],
      },
    ]
  );
});

test('Next and Nest arguments remain discrete', () => {
  assert.deepEqual(
    buildFrameworkCommands('next', 'site', {
      packageManager: 'yarn',
      typescript: false,
      eslint: false,
      git: false,
    }),
    [
      {
        executable: 'yarn',
        args: [
          'create',
          'next-app',
          'site',
          '--js',
          '--no-linter',
          '--use-yarn',
          '--disable-git',
          '--yes',
        ],
      },
    ]
  );
  assert.deepEqual(
    buildFrameworkCommands('nest', 'api', {
      packageManager: 'npm',
      typescript: true,
      git: false,
    }),
    [
      {
        executable: 'npx',
        args: [
          '@nestjs/cli@latest',
          'new',
          'api',
          '--package-manager',
          'npm',
          '--language',
          'TypeScript',
          '--skip-git',
        ],
      },
    ]
  );
});

test('Angular CLI uses npx and forwards package-manager and git flags', () => {
  assert.deepEqual(getFrameworkRequirements('angular', { packageManager: 'yarn' }), ['node', 'npx', 'yarn', 'git']);
  assert.deepEqual(getFrameworkRequirements('angular', { git: false, noInstall: true }), ['node', 'npx']);
  assert.deepEqual(
    buildFrameworkCommands('angular', 'ng-app', {
      packageManager: 'npm',
      git: true,
    }),
    [
      {
        executable: 'npx',
        args: [
          '--yes',
          '@angular/cli@latest',
          'new',
          'ng-app',
          '--interactive=false',
          '--package-manager',
          'npm',
        ],
      },
    ]
  );
  assert.deepEqual(
    buildFrameworkCommands('angular', 'ng-app', {
      packageManager: 'pnpm',
      git: false,
      noInstall: true,
    }),
    [
      {
        executable: 'npx',
        args: [
          '--yes',
          '@angular/cli@latest',
          'new',
          'ng-app',
          '--interactive=false',
          '--package-manager',
          'pnpm',
          '--skip-git',
          '--skip-install',
        ],
      },
    ]
  );
});

test('Go initializes a new module with a runnable example and test, and optional Git', () => {
  const target = 'example-app';
  const runner = path.resolve(__dirname, '../src/recipes/action-runner.js');
  const commands = buildFrameworkCommands('go', target);
  assert.deepEqual(commands[0], { executable: process.execPath, args: [runner, 'mkdir', path.resolve(target), 'exclusive'] });
  assert.deepEqual(commands[1], { executable: 'go', args: ['mod', 'init', '--', target], cwd: target });
  for (const [index, file, expected] of [[2, 'main.go', /func main\(\)/], [3, 'main_test.go', /func Example\(\)/]]) {
    assert.equal(commands[index].executable, process.execPath);
    assert.deepEqual(commands[index].args.slice(0, 3), [runner, 'write', path.resolve(target, file)]);
    assert.match(Buffer.from(commands[index].args[3], 'base64').toString(), expected);
  }
  assert.deepEqual(commands.slice(4), [{ executable: 'git', args: ['-C', target, 'init'] }]);
  const override = buildFrameworkCommands('golang', target, { git: false, values: { module: 'example.com/team/app' } });
  assert.deepEqual(override[1].args, ['mod', 'init', '--', 'example.com/team/app']);
  assert.equal(override.length, 4);
});

test('Rust creates a binary with explicit VCS selection', () => {
  for (const git of [true, false]) {
    assert.deepEqual(buildFrameworkCommands('rust', 'my-cli', { git }), [
      { executable: 'cargo', args: ['new', '--bin', '--vcs', git ? 'git' : 'none', 'my-cli'] },
    ]);
  }
});

test('Go and Rust requirements follow Git and reject unsupported scaffold presets', () => {
  for (const [name, tool] of [['go', 'go'], ['rust', 'cargo']]) {
    assert.deepEqual(getFrameworkRequirements(name), ['node', tool, 'git']);
    assert.deepEqual(getFrameworkRequirements(name, { git: false }), ['node', tool]);
    assert.doesNotThrow(() => validateFrameworkOptions(name, { git: false }));
    for (const options of [{ typescript: true }, { packageManager: 'npm' }, { python: 'python3' }, { noInstall: true }, { eslint: false }]) {
      assert.throws(() => validateFrameworkOptions(name, options), /does not support/);
    }
    assert.throws(() => buildFrameworkCommands(name, 'demo', { values: { unexpected: 'value' } }), /does not define input/);
  }
});

test('Python frameworks create a virtual environment and install the project', () => {
  const commands = buildFrameworkCommands('fastapi', 'my-api', { git: false });
  assert.equal(commands[0].executable, 'node');
  assert.match(commands[0].args[0], /python-project\.js$/);
  assert.deepEqual(commands[0].args.slice(1), ['fastapi', 'my-api']);
  assert.deepEqual(commands[1], {
    executable: process.platform === 'win32' ? 'python' : 'python3',
    args: ['-m', 'venv', path.join('my-api', '.venv')],
  });
  assert.deepEqual(commands[2].args, ['-m', 'pip', 'install', '-e', 'my-api[dev]']);
});

test('Django uses the official startproject command after setup', () => {
  const commands = buildFrameworkCommands('django', 'my-app', { git: true });
  assert.deepEqual(commands.at(-2).args, ['-m', 'django', 'startproject', 'config', 'my-app']);
  assert.deepEqual(commands.at(-1), { executable: 'git', args: ['-C', 'my-app', 'init'] });
});

test('no-install is forwarded to supported scaffolders', () => {
  assert.ok(
    buildFrameworkCommands('next', 'site', { noInstall: true, git: false })[0].args.includes('--skip-install')
  );
  assert.ok(
    buildFrameworkCommands('react_native', 'mobile', { noInstall: true, git: false })[0].args.includes('--no-install')
  );
  assert.deepEqual(buildFrameworkCommands('fastapi', 'api', { noInstall: true, git: false }).length, 1);
});

test('device builders do not require shell chaining', () => {
  assert.deepEqual(buildAndroidCommands('Pixel_10', { coldBoot: true }), [
    { executable: 'emulator', args: ['-avd', 'Pixel_10', '-no-snapshot-load'] },
  ]);
  assert.deepEqual(buildIOSBootCommands('DEVICE-ID'), [
    { executable: 'open', args: ['-a', 'Simulator'] },
    { executable: 'xcrun', args: ['simctl', 'boot', 'DEVICE-ID'] },
  ]);
  assert.deepEqual(buildIOSShutdownCommands(), [
    { executable: 'xcrun', args: ['simctl', 'shutdown', 'all'] },
  ]);
});
