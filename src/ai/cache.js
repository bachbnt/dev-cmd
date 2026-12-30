// Copyright (c) 2026 bachbnt

const fs = require('fs');
const { createHash } = require('crypto');
const { readJson, writeJsonAtomic } = require('../store/json-store');

// Incremental scan cache. Logs are append-only, so for each file we keep the requests found so
// far, the byte position read up to, and the reader's state there (needed by Codex, whose requests
// are differences between running totals). Next time only the new bytes are read. The cache holds
// usage metadata and paths. Fingerprints are digests, never raw log excerpts.
//
// When size or mtime changes, resume only if the file did not shrink and
// the digests of the head and the bytes before the saved offset still match.

const CACHE_VERSION = 2;
const HEAD_BYTES = 256;
const CHECK_BYTES = 64;

function emptyCache() {
  return { version: CACHE_VERSION, files: {} };
}

function loadCache(file) {
  const cache = readJson(file, { fallback: undefined });
  if (!cache) return emptyCache();
  if (cache.version !== CACHE_VERSION || typeof cache.files !== 'object' || cache.files === null) {
    return { ...emptyCache(), needsRewrite: true };
  }
  return cache;
}

function saveCache(file, cache) {
  // Compact JSON: this file can hold tens of thousands of records.
  writeJsonAtomic(file, cache, { space: 0 });
}

// Records as arrays with a string table: [key, model, session, project, at, ...token counts].
function encodeRecords(records) {
  const table = [];
  const index = new Map();
  const id = (text) => {
    if (!index.has(text)) {
      index.set(text, table.length);
      table.push(text);
    }
    return index.get(text);
  };
  const rows = records.map((record) => {
    const { input, output, cache_read: read, cache_write_5m: five, cache_write_1h: hour } = record.tokens;
    return [
      record.key, id(record.model), id(record.session), id(record.project), record.at, input, output, read, five, hour,
      id(record.cwd ?? ''), id(record.branch ?? ''), record.sidechain ? 1 : 0,
    ];
  });
  return { table, rows };
}

function decodeRecords(tool, { table, rows }) {
  return rows.map(([key, model, session, project, at, input, output, read, five, hour, cwd, branch, sidechain]) => ({
    key,
    tool,
    model: table[model],
    session: table[session],
    project: table[project],
    cwd: table[cwd] ?? '',
    branch: table[branch] ?? '',
    sidechain: sidechain === 1,
    at,
    tokens: {
      input, output, cache_read: read, cache_write_5m: five, cache_write_1h: hour,
    },
  }));
}

async function readRange(handle, position, length) {
  if (length <= 0) return '';
  const buffer = Buffer.alloc(length);
  const { bytesRead } = await handle.read(buffer, 0, length, position);
  return createHash('sha256').update(buffer.subarray(0, bytesRead)).digest('hex');
}

// First bytes of the file and the bytes just before `offset`.
async function fingerprint(file, size, offset) {
  const handle = await fs.promises.open(file, 'r');
  try {
    const head = await readRange(handle, 0, Math.min(HEAD_BYTES, size));
    const checkLength = Math.min(CHECK_BYTES, offset);
    const check = await readRange(handle, offset - checkLength, checkLength);
    return { head, check };
  } finally {
    await handle.close();
  }
}

// Can the cached entry be extended with the bytes after `entry.offset`?
async function canResume(file, entry, size) {
  if (size < entry.size || size < entry.offset) return false;
  // For a short file the original head ends before the appended bytes.
  const now = await fingerprint(file, entry.size, entry.offset);
  return now.head === entry.head && now.check === entry.check;
}

module.exports = {
  CACHE_VERSION,
  canResume,
  decodeRecords,
  emptyCache,
  encodeRecords,
  fingerprint,
  loadCache,
  saveCache,
};
