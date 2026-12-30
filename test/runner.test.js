// Copyright (c) 2026 bachbnt

const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { runProcessCaptured, runSequenceCaptured } = require('../src/runner/captured');
const { runProcess, runSequence } = require('../src/runner/process');

function createChild() {
  const child = new EventEmitter();
  child.killed = false;
  child.kill = (signal) => {
    child.killed = true;
    child.emit('exit', null, signal);
    return true;
  };
  return child;
}

test('runner invokes executable and args with shell disabled', async () => {
  let invocation;
  const result = await runProcess(
    { executable: 'npm', args: ['create', 'vite@latest', 'app'] },
    {
      signalSource: new EventEmitter(),
      spawnImpl(executable, args, options) {
        invocation = { executable, args, options };
        const child = createChild();
        process.nextTick(() => child.emit('exit', 0, null));
        return child;
      },
    }
  );
  assert.equal(result.exitCode, 0);
  assert.deepEqual(invocation, {
    executable: 'npm',
    args: ['create', 'vite@latest', 'app'],
    options: { shell: false, stdio: 'inherit' },
  });
});

test('runner maps executable-not-found to exit code 127', async () => {
  const result = await runProcess(
    { executable: 'missing-command', args: [] },
    {
      signalSource: new EventEmitter(),
      spawnImpl() {
        const child = createChild();
        process.nextTick(() => {
          const error = new Error('spawn missing-command ENOENT');
          error.code = 'ENOENT';
          child.emit('error', error);
        });
        return child;
      },
    }
  );
  assert.equal(result.ok, false);
  assert.equal(result.exitCode, 127);
});

test('runner forwards SIGINT and returns conventional exit code 130', async () => {
  const signalSource = new EventEmitter();
  const child = createChild();
  const promise = runProcess(
    { executable: 'long-task', args: [] },
    { signalSource, spawnImpl: () => child }
  );
  signalSource.emit('SIGINT');
  const result = await promise;
  assert.equal(child.killed, true);
  assert.equal(result.signal, 'SIGINT');
  assert.equal(result.exitCode, 130);
});

test('sequence stops at the first failed process and preserves exit code', async () => {
  const invoked = [];
  const result = await runSequence(
    [
      { executable: 'first', args: [] },
      { executable: 'second', args: [] },
      { executable: 'third', args: [] },
    ],
    {
      signalSource: new EventEmitter(),
      spawnImpl(executable) {
        invoked.push(executable);
        const child = createChild();
        process.nextTick(() => child.emit('exit', executable === 'second' ? 7 : 0, null));
        return child;
      },
    }
  );
  assert.deepEqual(invoked, ['first', 'second']);
  assert.equal(result.exitCode, 7);
  assert.equal(result.failedIndex, 1);
});

test('captured runner truncates output across a sequence', async () => {
  const result = await runSequenceCaptured(
    [
      { executable: 'first', args: [] },
      { executable: 'second', args: [] },
    ],
    {
      maxOutputBytes: 5,
      spawnImpl(executable) {
        const child = createChild();
        child.stdout = new EventEmitter();
        child.stderr = new EventEmitter();
        process.nextTick(() => {
          child.stdout.emit('data', Buffer.from(executable));
          child.emit('exit', 0, null);
          child.emit('close', 0, null);
        });
        return child;
      },
    }
  );
  assert.equal(result.ok, true);
  assert.equal(result.output, 'first');
  assert.equal(result.outputTruncated, true);
});

test('a sequence shares its byte limit across multi-byte output', async () => {
  const commands = ['đ', 'abc'].map((executable) => ({ executable, args: [] }));
  const result = await runSequenceCaptured(commands, {
    maxOutputBytes: 3,
    spawnImpl(executable) {
      const child = createChild();
      child.stdout = new EventEmitter();
      process.nextTick(() => {
        child.stdout.emit('data', Buffer.from(executable));
        child.emit('close', 0, null);
      });
      return child;
    },
  });
  assert.equal(result.output, 'đa');
  assert.equal(result.outputTruncated, true);
});

test('captured UTF-8 survives split chunks and truncates before a partial character', async () => {
  const spawnImpl = () => {
    const child = createChild();
    child.stdout = new EventEmitter();
    process.nextTick(() => {
      const bytes = Buffer.from('đá');
      child.stdout.emit('data', bytes.subarray(0, 1));
      child.stdout.emit('data', bytes.subarray(1));
      child.emit('close', 0, null);
    });
    return child;
  };
  const command = { executable: 'fixture', args: [] };
  assert.equal((await runProcessCaptured(command, { spawnImpl })).stdout, 'đá');
  assert.equal((await runProcessCaptured(command, { spawnImpl, maxOutputBytes: 3 })).stdout, 'đ');
});

test('the sequence stops even if the timed out command handles TERM and exits successfully', async () => {
  const child = createChild();
  child.kill = () => child.emit('close', 0, null);
  const commands = ['first', 'second'].map((executable) => ({ executable, args: [] }));
  const result = await runSequenceCaptured(commands, { timeoutMs: 1, spawnImpl: () => child });
  assert.equal(result.failedIndex, 0);
  assert.equal(result.exitCode, 143);
  assert.equal(result.timedOut, true);
});

test('captured runner terminates timed out processes', async () => {
  const child = createChild();
  child.stdout = new EventEmitter();
  child.stderr = new EventEmitter();
  child.once('exit', () => setImmediate(() => {
    child.stderr.emit('data', 'stopping');
    child.emit('close', null, 'SIGTERM');
  }));
  const result = await runProcessCaptured(
    { executable: 'long-task', args: [] },
    {
      timeoutMs: 1,
      spawnImpl: () => child,
    }
  );
  assert.equal(child.killed, true);
  assert.equal(result.ok, false);
  assert.equal(result.timedOut, true);
  assert.equal(result.exitCode, 143);
  assert.equal(result.stderr, 'stopping');
});

test('timeout escalates when TERM is ignored and waits for close', async () => {
  const child = createChild();
  const signals = [];
  child.stdout = new EventEmitter();
  child.kill = (signal) => {
    child.killed = true;
    signals.push(signal);
    if (signal === 'SIGKILL') setImmediate(() => child.emit('close', null, signal));
    return true;
  };
  const result = await runProcessCaptured({ executable: 'slow', args: [] }, {
    timeoutMs: 1, killGraceMs: 5, spawnImpl: () => child,
  });
  assert.deepEqual(signals, ['SIGTERM', 'SIGKILL']);
  assert.equal(result.timedOut, true);
  assert.equal(result.signal, 'SIGKILL');
  assert.equal(result.ok, false);
});
