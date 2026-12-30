// Copyright (c) 2026 bachbnt

const fs = require('fs');
const os = require('os');
const path = require('path');
const { detectCleaners, loadCleaners } = require('../cleaners');
const { getPaths } = require('../config/paths');
const { getExistingProjects } = require('../projects/recent');
const { ARTIFACTS } = require('./catalog');
const {
  isGitIgnored, isTracked, lastCommitAgeDays, projectTracking,
} = require('./safety');
const { scanBrowsers } = require('./browsers');
const { scanSimulatorRuntimes } = require('./simruntimes');
const { measure } = require('./size');

// Finds what could be freed. Everything here only reads; deleting lives in `prune.js`.
//
// An item is `safe` only when it passes every gate; a failed gate makes it `review` with the
// reason, and tracked files make it `blocked`:
//   1. a manifest next to it proves it belongs to a project of that kind
//   2. a lockfile exists (for dependency folders), so installing again gives the same result
//   3. Git ignores it (so it is not part of the project)
//   4. the project has not been touched for `olderThanDays`

const MARKERS = ['package.json', 'pyproject.toml', 'requirements.txt', 'setup.py', 'Pipfile', 'Cargo.toml', 'pubspec.yaml', 'Podfile'];
const ACTIVITY_FILES = new Set([...MARKERS, 'Cargo.lock', 'pubspec.lock', ...ARTIFACTS.flatMap((item) => item.lockfiles || [])]);
const SKIP_DIRECTORIES = new Set(['node_modules', '.git', 'Library', 'Applications', 'Pods', 'venv', '.venv', 'target']);
const DAY_MS = 86_400_000;

function scanOptions({ homeDir = os.homedir(), platform = process.platform, spawnSync, now, options }) {
  return {
    homeDir, platform, spawnSync,
    now: now ? now().getTime() : Date.now(),
    roots: (options.roots || []).map((root) => path.resolve(root)),
    olderThanDays: Number(options.olderThan ?? 30),
  };
}

function hasAny(root, names, fsImpl = fs) {
  return names.some((name) => fsImpl.existsSync(path.join(root, name)));
}

function newestMtime(root, names, fsImpl = fs) {
  let newest = 0;
  for (const name of names) {
    try {
      newest = Math.max(newest, fsImpl.statSync(path.join(root, name)).mtimeMs);
    } catch {}
  }
  return newest;
}

// Project folders under the roots (depth-limited). A folder with a marker is a project and is not
// searched further; hidden folders and dependency folders are skipped.
function discoverProjects(roots, { maxDepth = 3, fsImpl = fs } = {}) {
  const found = [];
  function walk(directory, depth) {
    if (hasAny(directory, MARKERS, fsImpl)) {
      found.push(directory);
      return;
    }
    if (depth >= maxDepth) return;
    let entries;
    try {
      entries = fsImpl.readdirSync(directory, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (!entry.isDirectory() || entry.isSymbolicLink()) continue;
      if (entry.name.startsWith('.') || SKIP_DIRECTORIES.has(entry.name)) continue;
      walk(path.join(directory, entry.name), depth + 1);
    }
  }
  for (const root of roots) walk(path.resolve(root), 0);
  return [...new Set(found)];
}

function assessArtifact(root, artifact, context) {
  const { tracked, olderThanDays, ageDays, fsImpl } = context;
  const reasons = [];
  let tier = 'safe';
  const downgrade = (reason, to = 'review') => {
    reasons.push(reason);
    if (tier !== 'blocked') tier = to;
  };
  if (!hasAny(root, artifact.manifest, fsImpl)) downgrade(`no ${artifact.manifest[0]} next to it`);
  if (artifact.kind === 'reinstall' && !hasAny(root, artifact.lockfiles, fsImpl)) downgrade('no lockfile, so installing again may give different versions');
  if (context.trackingError) {
    downgrade(context.trackingError, 'blocked');
  } else if (tracked === undefined) {
    downgrade('not a Git repository, so it cannot be confirmed as disposable');
  } else if (isTracked(tracked, artifact.dir)) {
    downgrade('it contains files tracked by Git', 'blocked');
  } else {
    const ignored = context.isIgnored(artifact.dir);
    if (ignored === false) downgrade('Git does not ignore it');
    else if (ignored === undefined) downgrade('could not verify Git ignore rules');
  }
  if (ageDays === undefined) downgrade('the project age is unknown');
  else if (ageDays < olderThanDays) downgrade(`the project was used ${Math.floor(ageDays)} day(s) ago (limit ${olderThanDays})`);
  return { tier, reasons };
}

// Shared by scans and the final pre-removal check. Refresh these facts for
// each removal without walking or measuring any build directories again.
function projectContext(root, { olderThanDays = 30, now = Date.now(), fsImpl = fs, spawnSync } = {}) {
  const gitOptions = { spawnSync };
  const commitAge = lastCommitAgeDays(root, { ...gitOptions, now });
  const touched = newestMtime(root, ACTIVITY_FILES, fsImpl);
  const ageDays = touched ? Math.min(commitAge ?? Infinity, Math.max(0, (now - touched) / DAY_MS)) : commitAge;
  return {
    fsImpl, olderThanDays, ageDays,
    ...projectTracking(root, { fsImpl, spawnSync }),
    isIgnored: (relative) => isGitIgnored(root, relative, gitOptions),
  };
}

// Items for the artifact folders of every project. Each is measured once.
async function scanProjects(projectRoots, options = {}) {
  const { fsImpl = fs, measureOptions } = options;
  const items = [];
  for (const root of projectRoots) {
    const present = ARTIFACTS.filter((artifact) => fsImpl.existsSync(path.join(root, artifact.dir)));
    if (present.length === 0) continue;
    const context = projectContext(root, options);
    const { ageDays } = context;
    for (const artifact of present) {
      const full = path.join(root, artifact.dir);
      const size = await measure(full, measureOptions);
      const assessment = assessArtifact(root, artifact, context);
      items.push({
        kind: 'project-artifact',
        id: `${root}::${artifact.dir}`,
        path: full,
        project: path.basename(root),
        projectRoot: root,
        artifact: artifact.dir,
        artifactKind: artifact.kind,
        bytes: size.bytes,
        bytesIsEstimate: size.shared,
        unreadable: size.unreadable,
        ageDays: ageDays === undefined ? null : Math.floor(ageDays),
        tier: assessment.tier,
        reasons: assessment.reasons,
        recreate: artifact.recreate,
      });
    }
  }
  return items;
}

// Items for the global caches (npm, pip, Xcode, ...). Display-only caches have tier `blocked`.
async function scanGlobal({
  homeDir = os.homedir(), platform = process.platform, env = process.env, fsImpl = fs, registry, measureOptions, includeInfo = true,
} = {}) {
  const cleaners = registry || loadCleaners({ homeDir });
  const items = [];
  for (const { cleaner, paths, hasTool } of detectCleaners(cleaners, { homeDir, platform, env, fsImpl })) {
    const displayOnly = cleaner.category === 'info';
    if (displayOnly && !includeInfo) continue;
    let bytes = 0;
    let estimate = false;
    let unreadable = 0;
    for (const entry of paths) {
      if (!fsImpl.existsSync(entry)) continue;
      const size = await measure(entry, measureOptions);
      bytes += size.bytes;
      estimate = estimate || size.shared;
      unreadable += size.unreadable;
    }
    const usable = displayOnly || Boolean(cleaner.clean?.paths) || hasTool;
    items.push({
      kind: displayOnly ? 'info' : 'global-cache',
      id: cleaner.id,
      name: cleaner.name,
      path: paths[0] || null,
      paths,
      bytes,
      bytesIsEstimate: estimate,
      unreadable,
      tier: usable ? cleaner.tier : 'blocked',
      reasons: usable ? [] : [`${cleaner.detect.executable || 'its tool'} is not installed`],
      displayOnly,
      recreate: cleaner.recreate,
      needsAdmin: cleaner.needsAdmin,
      clean: cleaner.clean || null,
    });
  }
  return items;
}

function projectDirectories(roots, fsImpl, recentFile) {
  if (roots.length) return discoverProjects(roots, { fsImpl });
  const recent = getExistingProjects({ file: recentFile, fsImpl });
  return [...new Set(recent.map((project) => project.path))];
}

// A scoped prune must not walk unrelated caches, launch Xcode tools or
// probe repositories outside the selected category.
async function scanAll(options = {}) {
  const {
    homeDir = os.homedir(), roots = [], now = Date.now(), recentFile = getPaths(homeDir).projectsFile, fsImpl = fs, scope,
  } = options;
  const include = (category) => !scope || scope === category;
  const projectRoots = include('projects') ? projectDirectories(roots, fsImpl, recentFile) : [];
  const [projects, globals, browsers] = await Promise.all([
    scanProjects(projectRoots, { ...options, now }),
    include('caches') ? scanGlobal({ ...options, homeDir }) : [],
    include('browsers') ? scanBrowsers({ ...options, homeDir }) : [],
  ]);
  const runtimes = include('caches') ? scanSimulatorRuntimes(options) : [];
  const items = [...projects, ...globals, ...runtimes, ...browsers].sort((left, right) => right.bytes - left.bytes);
  const totals = { bytes: 0, reclaimableBytes: 0 };
  for (const item of items) {
    totals.bytes += item.bytes;
    if (item.tier === 'safe') totals.reclaimableBytes += item.bytes;
  }
  return {
    scannedAt: new Date(now).toISOString(),
    totals,
    projectCount: projectRoots.length,
    recentLimited: roots.length === 0 && projectRoots.length >= 50,
    items,
  };
}

module.exports = { assessArtifact, discoverProjects, projectContext, scanAll, scanGlobal, scanOptions, scanProjects };
