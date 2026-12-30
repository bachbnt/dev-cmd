#!/usr/bin/env node
// Copyright (c) 2026 bachbnt

const fs = require('fs');
const path = require('path');
const { CLEAN_TARGETS, PYTHON_TYPES } = require('../disk/catalog');
const { isInside, isTracked, projectTracking } = require('../disk/safety');

const root = fs.realpathSync(process.argv[2] || '.');
const type = process.argv[3] || 'unknown';

const PYTHON_CACHE_DIRECTORIES = new Set(['__pycache__', '.pytest_cache', '.mypy_cache', '.ruff_cache']);
const PYTHON_SKIP_DIRECTORIES = new Set(['.git', '.venv', '.tox', 'node_modules']);

const { tracked, trackingError } = projectTracking(root);
if (trackingError) {
  console.error(trackingError);
  process.exitCode = 1;
  return;
}

function removeUnlessTracked(fullPath, isDirectory = true) {
  const relative = path.relative(root, fullPath);
  if (!relative || !isInside(root, fullPath)) return;
  // Git paths are relative to the project. A linked parent could redirect the
  // removal outside the project or to a different tracked path inside it.
  let current = root;
  for (const part of relative.split(path.sep)) {
    current = path.join(current, part);
    const stat = fs.lstatSync(current, { throwIfNoEntry: false });
    if (!stat) return;
    if (stat.isSymbolicLink()) {
      console.log(`Skipped ${relative}: symbolic link at ${current}.`);
      return;
    }
  }
  if (path.relative(fullPath, fs.realpathSync(fullPath)) !== '') return;
  if (isTracked(tracked, relative)) {
    console.log(`Skipped ${relative.split(path.sep).join('/')}: ${isDirectory ? 'it contains files tracked by Git' : 'it is tracked by Git'}.`);
    return;
  }
  fs.rmSync(fullPath, { recursive: true, force: true });
}

function removePythonCaches(directory) {
  let entries;
  try {
    entries = fs.readdirSync(directory, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory() && PYTHON_CACHE_DIRECTORIES.has(entry.name)) {
      removeUnlessTracked(fullPath);
    } else if (entry.isDirectory() && !PYTHON_SKIP_DIRECTORIES.has(entry.name)) {
      removePythonCaches(fullPath);
    } else if (entry.isFile() && /\.py[co]$/.test(entry.name)) {
      removeUnlessTracked(fullPath, false);
    }
  }
}

for (const target of CLEAN_TARGETS[type] || CLEAN_TARGETS.node) {
  removeUnlessTracked(path.join(root, target));
}

if (PYTHON_TYPES.includes(type)) removePythonCaches(root);
