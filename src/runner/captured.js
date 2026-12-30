// Copyright (c) 2026 bachbnt

const { StringDecoder } = require('string_decoder');
const { SIGNAL_EXIT_CODES } = require('./process');
const { spawnProcess } = require('./spawn');

function exitStatus(code, signal, timedOut) {
  if (timedOut) return { ok: false, exitCode: SIGNAL_EXIT_CODES.SIGTERM, signal: signal || 'SIGTERM', timedOut: true };
  if (signal) return { ok: false, exitCode: SIGNAL_EXIT_CODES[signal] || 1, signal, timedOut: false };
  return { ok: code === 0, exitCode: code ?? 1 };
}

function groupExists(pid) {
  try {
    process.kill(-pid, 0);
    return true;
  } catch {
    return false;
  }
}

function signalChild(child, signal, ownGroup) {
  if (ownGroup && child.pid) {
    try {
      process.kill(-child.pid, signal);
      return;
    } catch (error) {
      if (error.code === 'ESRCH') return;
    }
  }
  // child.killed means a signal was sent, not that the process has exited.
  if (child.exitCode == null && child.signalCode == null) {
    try { child.kill(signal); } catch {}
  }
}

function runProcessCaptured(command, options = {}) {
  const spawnImpl = options.spawnImpl || spawnProcess;
  const maxOutputBytes = Number.isInteger(options.maxOutputBytes) && options.maxOutputBytes >= 0
    ? options.maxOutputBytes
    : Infinity;
  const timeoutMs = Number.isInteger(options.timeoutMs) && options.timeoutMs > 0
    ? options.timeoutMs
    : 0;
  const killGraceMs = Number.isInteger(options.killGraceMs) && options.killGraceMs >= 0 ? options.killGraceMs : 1000;
  // A timed npm/cargo invocation can leave descendants holding its pipes.
  // Only signal groups we created ourselves.
  const ownGroup = timeoutMs > 0 && process.platform !== 'win32' && !options.spawnImpl;
  return new Promise((resolve) => {
    let settled = false;
    const output = { stdout: '', stderr: '' };
    const decoders = { stdout: new StringDecoder(), stderr: new StringDecoder() };
    let outputBytes = 0;
    let outputTruncated = false;
    let timedOut = false;
    let forced = false;
    let closedStatus;
    let child;
    let timer;

    const finish = (result) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      // An incomplete character at the byte limit would otherwise be
      // replaced with a three-byte replacement character.
      if (!outputTruncated) {
        output.stdout += decoders.stdout.end();
        output.stderr += decoders.stderr.end();
      }
      resolve({ ...result, ...output, outputTruncated });
    };

    const appendOutput = (stream, data) => {
      const buffer = Buffer.isBuffer(data) ? data : Buffer.from(String(data));
      const remaining = maxOutputBytes - outputBytes;
      if (remaining <= 0) {
        if (buffer.length > 0) outputTruncated = true;
        return;
      }
      const chunkBuffer = buffer.length > remaining ? buffer.subarray(0, remaining) : buffer;
      output[stream] += decoders[stream].write(chunkBuffer);
      outputBytes += chunkBuffer.length;
      if (chunkBuffer.length < buffer.length) outputTruncated = true;
    };

    try {
      const spawnOptions = { shell: false, stdio: 'pipe' };
      if (ownGroup) spawnOptions.detached = true;
      if (command.cwd) spawnOptions.cwd = command.cwd;
      child = spawnImpl(command.executable, command.args, spawnOptions);
    } catch (error) {
      finish({ ok: false, exitCode: error.code === 'ENOENT' ? 127 : 1, error });
      return;
    }

    const drainTimeout = () => {
      // An inherited pipe can outlive even a killed process.
      child.stdout?.destroy?.();
      child.stderr?.destroy?.();
      child.unref?.();
      finish(exitStatus(child.exitCode, child.signalCode || 'SIGKILL', true));
    };
    const forceStop = () => {
      forced = true;
      timer = setTimeout(drainTimeout, 1000);
      signalChild(child, 'SIGKILL', ownGroup);
      if (closedStatus) finish(closedStatus);
    };
    const terminate = () => {
      timedOut = true;
      timer = setTimeout(forceStop, killGraceMs);
      signalChild(child, 'SIGTERM', ownGroup);
    };
    if (timeoutMs) timer = setTimeout(terminate, timeoutMs);

    child.stdout?.on('data', (data) => appendOutput('stdout', data));
    child.stderr?.on('data', (data) => appendOutput('stderr', data));

    child.on('error', (error) => {
      if (timedOut && child.pid) return;
      finish({ ok: false, exitCode: error.code === 'ENOENT' ? 127 : 1, error });
    });
    // For piped output, close follows exit and includes all buffered data.
    const done = (code, signal) => {
      closedStatus = exitStatus(code, signal, timedOut);
      // A wrapper can exit on TERM while a worker without shared pipes
      // ignores it. Keep the escalation timer until its group is gone.
      if (timedOut && !forced && ownGroup && child.pid && groupExists(child.pid)) return;
      finish(closedStatus);
    };
    child.once('close', done);
    if (!child.stdout && !child.stderr) child.once('exit', done);
  });
}

async function runSequenceCaptured(commands, options = {}) {
  let output = '';
  let outputBytes = 0;
  let outputTruncated = false;
  for (let index = 0; index < commands.length; index += 1) {
    const remaining = Number.isInteger(options.maxOutputBytes) && options.maxOutputBytes >= 0
      ? Math.max(options.maxOutputBytes - outputBytes, 0)
      : undefined;
    const result = await runProcessCaptured(commands[index], {
      ...options,
      maxOutputBytes: remaining,
    });
    output += result.stdout + result.stderr;
    outputBytes += Buffer.byteLength(result.stdout) + Buffer.byteLength(result.stderr);
    outputTruncated ||= result.outputTruncated;
    if (!result.ok) {
      return { ...result, output, outputTruncated, failedCommand: commands[index], failedIndex: index };
    }
  }
  return { ok: true, exitCode: 0, output, outputTruncated };
}

module.exports = { runProcessCaptured, runSequenceCaptured };
