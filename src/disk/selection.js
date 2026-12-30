// Copyright (c) 2026 bachbnt

const path = require('path');

// Index only the requested references. An item may match a reference by
// both path and id, so count distinct items, not matching fields.
function selectItems(items, { only, allSafe }) {
  if (allSafe) return items.filter((item) => item.tier === 'safe');
  if (!only?.length) return [];

  const matches = new Map(only.map((ref) => [ref, new Set()]));
  const paths = new Map();
  for (const [ref, found] of matches) {
    const absolute = path.resolve(ref);
    if (!paths.has(absolute)) paths.set(absolute, []);
    paths.get(absolute).push(found);
  }
  for (const item of items) {
    matches.get(item.id)?.add(item);
    matches.get(item.name)?.add(item);
    if (item.kind === 'project-artifact') matches.get(`${item.project}/${item.artifact}`)?.add(item);
    for (const found of paths.get(item.path) || []) found.add(item);
  }

  const selected = new Set();
  for (const [ref, found] of matches) {
    if (!found.size) throw new Error(`Nothing matches --only ${ref}. Run dev prune to see item ids and paths.`);
    if (found.size > 1) {
      const choices = [...found].map((item) => item.path || item.id).join('\n');
      throw new Error(`Ambiguous --only ${ref}. Use a unique id or absolute path.\n${choices}`);
    }
    const [item] = found;
    selected.add(item);
  }
  return items.filter((item) => selected.has(item));
}

module.exports = { selectItems };
