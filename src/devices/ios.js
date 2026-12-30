// Copyright (c) 2026 bachbnt

const { readProcessOutput } = require('../runner/spawn');

function parseRuntime(runtime) {
  return runtime
    .replace(/^com\.apple\.CoreSimulator\.SimRuntime\./, '')
    .replace(/-/g, ' ')
    .replace(/(?<=\d) (?=\d)/g, '.');
}

function parseIOSDevices(output) {
  const data = typeof output === 'string' ? JSON.parse(output) : output;
  const result = [];
  for (const [runtime, devices] of Object.entries(data.devices || {})) {
    for (const device of devices) {
      if (device.isAvailable && device.name) {
        result.push({
          id: device.udid,
          name: device.name,
          runtime: parseRuntime(runtime),
          status: device.state || 'Shutdown',
        });
      }
    }
  }
  return result;
}

function getIOSDevices(options = {}) {
  const executeFileSync = options.executeFileSync || readProcessOutput;
  try {
    const output = executeFileSync('xcrun', ['simctl', 'list', 'devices', 'available', '-j'], {
      encoding: 'utf8',
      stdio: ['pipe', 'pipe', 'ignore'],
    });
    return parseIOSDevices(output);
  } catch (error) {
    return [];
  }
}

module.exports = {
  getIOSDevices,
  parseIOSDevices,
  parseRuntime,
};
