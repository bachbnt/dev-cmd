#!/usr/bin/env node
// Copyright (c) 2026 bachbnt

// End-to-end check of the Recycle Bin features on a real Windows machine, meant for the disposable
// windows runner in CI (see .github/workflows/ci.yml, job "windows-e2e"). It sends a real file and a
// real folder to the real Recycle Bin through PowerShell, then empties the Recycle Bin.
//
// Do not run it on a computer you care about: it empties your Recycle Bin.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { moveToTrash } = require('../src/disk/trash');
const { emptyTrash } = require('../src/disk/trashbin');
const { spawnSyncProcess } = require('../src/runner/spawn');

if (process.platform !== 'win32') {
  console.log('windows-e2e: not Windows, nothing to do.');
  process.exit(0);
}
if (!process.env.CI && process.argv[2] !== '--i-know-this-empties-my-recycle-bin') {
  console.error('windows-e2e empties the Recycle Bin. Run it in CI, or pass --i-know-this-empties-my-recycle-bin.');
  process.exit(2);
}

const steps = [];

async function step(name, work) {
  process.stdout.write(`- ${name} ... `);
  try {
    const note = await work();
    console.log(`ok${note ? ` (${note})` : ''}`);
    steps.push({ name, ok: true });
  } catch (error) {
    console.log('FAILED');
    console.log(`    ${String(error.stack || error.message).split('\n').join('\n    ')}`);
    steps.push({ name, ok: false });
  }
}

// The names of what is in the Recycle Bin, asked from the shell itself (not from DevCmd).
function recycleBinNames() {
  const script = '(New-Object -ComObject Shell.Application).NameSpace(10).Items() | ForEach-Object { $_.Name }';
  const result = spawnSyncProcess('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], { encoding: 'utf8' });
  assert.equal(result.status, 0, String(result.stderr));
  return String(result.stdout).split(/\r?\n/).filter(Boolean);
}

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'devcmd-win-e2e-'));
const file = path.join(dir, 'one file.tmp');
const folder = path.join(dir, 'a folder');

(async () => {
  await step('a file goes to the Recycle Bin', () => {
    fs.writeFileSync(file, 'x'.repeat(2000));
    const result = moveToTrash(file);
    assert.equal(result.ok, true, result.reason);
    assert.equal(fs.existsSync(file), false, 'the file is still where it was');
    assert.ok(recycleBinNames().some((name) => name.startsWith('one file')), 'the file is not in the Recycle Bin');
    return result.method;
  });

  await step('a folder goes to the Recycle Bin', () => {
    fs.mkdirSync(path.join(folder, 'inner'), { recursive: true });
    fs.writeFileSync(path.join(folder, 'inner', 'two.tmp'), 'y'.repeat(2000));
    const result = moveToTrash(folder);
    assert.equal(result.ok, true, result.reason);
    assert.equal(fs.existsSync(folder), false, 'the folder is still where it was');
    assert.ok(recycleBinNames().includes('a folder'), 'the folder is not in the Recycle Bin');
    return result.method;
  });

  await step('a path that is not there is refused, not ignored', () => {
    const result = moveToTrash(path.join(dir, 'missing.tmp'));
    assert.equal(result.ok, false);
    return result.reason.split('\n')[0].slice(0, 60);
  });

  await step('a path with quotes and spaces still works', () => {
    const odd = path.join(dir, "it's a (1) & more [x] #.tmp");
    fs.writeFileSync(odd, 'z');
    const result = moveToTrash(odd);
    assert.equal(result.ok, true, result.reason);
    assert.equal(fs.existsSync(odd), false);
  });

  await step('diagnostics: drives and Recycle Bin folders (never fails)', () => {
    const script = [
      'Get-PSDrive -PSProvider FileSystem | ForEach-Object { "$($_.Name): root=$($_.Root) free=$($_.Free) recycle=" + (Test-Path -LiteralPath ($_.Root + \'$Recycle.Bin\') -ErrorAction SilentlyContinue) }',
      'Get-PSDrive -PSProvider FileSystem | ForEach-Object { try { Clear-RecycleBin -DriveLetter $_.Name -Force -ErrorAction Stop; "$($_.Name): cleared" } catch { "$($_.Name): " + $_.Exception.Message } }',
    ].join('; ');
    const result = spawnSyncProcess('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], { encoding: 'utf8' });
    return `\n      ${String(result.stdout).trim().split(/\r?\n/).join('\n      ')}\n      ${String(result.stderr).trim().split(/\r?\n/).join('\n      ')}`;
  });

  await step('the Recycle Bin is emptied', () => {
    const result = emptyTrash();
    assert.equal(result.ok, true, result.reason);
    assert.deepEqual(recycleBinNames(), []);
  });

  fs.rmSync(dir, { recursive: true, force: true });
  const failed = steps.filter((entry) => !entry.ok);
  console.log(`\n${steps.length - failed.length}/${steps.length} steps passed.`);
  process.exit(failed.length ? 1 : 0);
})();
