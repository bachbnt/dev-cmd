// Copyright (c) 2026 bachbnt

const { platformSupport } = require('../apps');
const macos = require('../apps/macos');
const { readPruneLog, logPrune } = require('../disk/audit');
const { scanAppCaches } = require('../disk/appcaches');
const { pruneItems } = require('../disk/prune');
const { describe, itemTable, sizeText } = require('../disk/render');
const { scanAll, scanOptions } = require('../disk/scan');
const { selectItems } = require('../disk/selection');
const { emptyCommand, emptyTrash, trashSize } = require('../disk/trashbin');
const { formatBytes } = require('../disk/size');
const { listTasks, planClear, runTask } = require('../maintenance');
const { formatCommand } = require('../runner/command');
const { spawnSyncProcess } = require('../runner/spawn');

// `dev prune`: review and remove selected items.
//   caches        global tool caches (npm, pip, Xcode DerivedData, ...), cleaned by the tool's own command
//   projects      rebuildable folders of your projects (node_modules, build output) that pass every safety gate
//   browsers      browser caches (never profiles, passwords or history), moved to the Trash
//   app-caches    caches and logs of apps, moved to the Trash (you choose each one)
//   trash         empty the system Trash, which deletes for good
//   apps [name]   uninstall a macOS app through Homebrew or move it to the Trash
//   maintenance   a short list of tasks; administrator tasks ask for your password in sudo itself
// Non-interactive removals require --yes. Project and cache items also require a selection.
// Nothing here is written to `dev history`, so `dev again` can never repeat a deletion.

const SUBCOMMANDS = ['caches', 'projects', 'browsers', 'app-caches', 'apps', 'trash', 'maintenance'];

// Recheck with a fresh clock before removal, even after a long interactive session.
function removalOptions({ homeDir, platform, spawnSync = spawnSyncProcess, olderThanDays }) {
  return { homeDir, platform, spawnSync, olderThanDays, allowReview: true };
}

async function gather(sub, config) {
  if (sub === 'app-caches') return { items: await scanAppCaches(config) };
  const scan = await scanAll({ ...config, scope: sub, includeInfo: false });
  // Only actionable categories are eligible. New kinds default to hidden.
  const wanted = ['global-cache', 'simulator-runtime', 'project-artifact', 'browser-cache'];
  return { items: scan.items.filter((item) => wanted.includes(item.kind)), totals: scan.totals };
}

function summarize(results) {
  const counts = { removed: 0, skipped: 0, failed: 0, freedBytes: 0 };
  for (const { status, freedBytes } of results) {
    if (['removed', 'skipped', 'failed'].includes(status)) counts[status] += 1;
    counts.freedBytes += freedBytes || 0;
  }
  return counts;
}

function assertSelectionRules({ positionals, options }) {
  const sub = positionals[0];
  if (sub && !SUBCOMMANDS.includes(sub)) throw new Error(`Unknown prune target "${sub}". Use one of: ${SUBCOMMANDS.join(', ')}.`);
  if (positionals.length > (sub === 'apps' ? 2 : 1)) throw new Error(`Unexpected argument for dev prune ${sub}.`);
  if (options.only?.length && options.allSafe) throw new Error('Choose either --only or --all-safe.');
  if (['trash', 'apps'].includes(sub) && (options.only?.length || options.allSafe)) {
    throw new Error(`dev prune ${sub} does not support --only or --all-safe.`);
  }
  if (sub === 'maintenance' && options.allSafe) throw new Error('dev prune maintenance does not support --all-safe.');
  if (sub && sub !== 'projects' && (options.roots?.length || options.olderThan)) {
    throw new Error(`dev prune ${sub} does not support --root or --older-than.`);
  }
  if (options.allSafe && !options.yes) {
    throw new Error('--all-safe removes things, so it needs --yes. Without --yes, run dev prune to see what would be removed.');
  }
}

async function planApp(config, name) {
  const support = platformSupport(config.platform);
  if (!support.automatic) return { mode: 'unsupported', hints: support.hints };
  const apps = macos.listApps(config);
  if (!name) return { mode: 'apps', apps: apps.map((app) => ({ name: app.name, path: app.path, bundleId: app.bundleId ?? null })) };
  const app = apps.find((candidate) => candidate.name.toLowerCase() === name.toLowerCase());
  if (!app) throw new Error(`No app named "${name}" in /Applications or ~/Applications.`);
  return { mode: 'app-plan', plan: await macos.planUninstall(app, config) };
}

function appItems(plan, { includeUserData = false } = {}) {
  const items = [{
    id: plan.app.path, kind: 'app', path: plan.app.path, bytes: plan.app.bytes, tier: 'review', reasons: [],
  }];
  const wanted = plan.leftovers.filter((entry) => entry.selected || (includeUserData && entry.confidence === 'exact'));
  for (const leftover of wanted) {
    items.push({
      id: leftover.path, kind: 'app-cache', path: leftover.path, bytes: leftover.bytes, tier: 'review', reasons: [],
    });
  }
  return items;
}

function caskCommand(cask, zap = false) {
  return { executable: 'brew', args: ['uninstall', '--cask', ...(zap ? ['--zap'] : []), cask] };
}

function showAppPlan(p, plan, title) {
  const lines = [`${plan.app.name}  ${formatBytes(plan.app.bytes)}  ${plan.app.path}`];
  if (plan.refused) lines.push(`Cannot uninstall: ${plan.refused}.`);
  for (const entry of plan.leftovers) {
    const selected = entry.selected && !plan.cask ? '[x]' : '[ ]';
    const match = entry.confidence === 'exact' ? 'bundle id match' : 'name match only';
    lines.push(`  ${selected} ${formatBytes(entry.bytes).padStart(9)}  ${entry.path}  (${match}${entry.userData ? ', your app data' : ''})`);
  }
  if (plan.cask) lines.push(`Homebrew command: ${formatCommand(caskCommand(plan.cask))}`);
  p.note(lines.join('\n'), title);
}

async function uninstallApp(plan, { homeDir, spawnSync = spawnSyncProcess }, includeUserData = false) {
  if (!plan.cask) return pruneItems(appItems(plan, { includeUserData }), { homeDir, allowReview: true });
  const id = `cask:${plan.cask}`;
  const invocation = caskCommand(plan.cask, includeUserData);
  const result = spawnSync(invocation.executable, invocation.args, { stdio: 'inherit' });
  const ok = result.status === 0;
  const command = formatCommand(invocation);
  const status = ok ? 'removed' : 'failed';
  try {
    logPrune({ id, path: null, tier: 'review', result: status, method: 'tool-command', command }, { homeDir });
  } catch {}
  return [{
    id, kind: 'app', path: null, bytes: 0, tier: 'review', status, method: 'tool-command', command,
    reason: ok ? undefined : result.error?.message || `brew exited ${result.status}`,
  }];
}

async function collectTrash(context, config, execute) {
  const size = await trashSize({ homeDir: config.homeDir, platform: context.platform });
  if (!execute) return { mode: 'trash', data: { ...size, dryRun: true, command: emptyCommand({ platform: context.platform }) ?? null }, exitCode: 0 };
  const result = emptyTrash({ platform: context.platform, spawnSync: context.spawnSync });
  try {
    logPrune({
      id: 'trash', path: null, bytes: size.known ? size.bytes : null, tier: 'review', result: result.ok ? 'removed' : 'failed', method: 'tool-command', command: result.command ? [result.command.executable, ...result.command.args].join(' ') : undefined, reason: result.reason,
    }, { homeDir: config.homeDir });
  } catch {}
  return { mode: 'trash', data: { ...size, emptied: result.ok, reason: result.reason }, exitCode: result.ok ? 0 : 1 };
}

function failed(results) {
  return results.some((result) => result.status === 'failed') ? 1 : 0;
}

async function collectMaintenance(context, config, execute) {
  const { options } = context;
  const tasks = listTasks({ platform: context.platform });
  const selected = [...new Set(options.only)].map((id) => {
    const task = tasks.find((candidate) => candidate.id === id);
    if (!task) throw new Error(`No maintenance task "${id}".`);
    return task;
  });
  if (!selected.length || !execute) {
    return { mode: 'maintenance', data: { tasks: selected.length ? selected : tasks, dryRun: Boolean(selected.length) }, exitCode: 0 };
  }
  const results = [];
  for (const task of selected) {
    const { id } = task;
    if (task.needsAdmin) {
      results.push({ id, status: 'skipped', reason: 'needs administrator rights: run dev prune maintenance in a terminal and type your password there' });
    } else {
      const result = await runTask(task, config);
      results.push({ id, status: result.ok ? 'removed' : 'failed' });
    }
  }
  return { mode: 'maintenance', data: { results }, exitCode: failed(results) };
}

async function collectApps(context, config, execute) {
  const planned = await planApp(config, context.positionals[1]);
  if (planned.mode !== 'app-plan') return { mode: planned.mode, data: planned, exitCode: 0 };
  const { plan } = planned;
  if (plan.refused) return { mode: 'app-plan', data: { ...plan, dryRun: true }, exitCode: 1 };
  if (!execute) return { mode: 'app-plan', data: { ...plan, dryRun: true }, exitCode: 0 };
  const results = await uninstallApp(plan, config);
  return { mode: 'app-result', data: { results, ...summarize(results) }, exitCode: failed(results) };
}

// Non-interactive core, also behind --json.
async function collectPrune(context) {
  const { options, positionals } = context;
  const config = scanOptions(context);
  const sub = positionals[0];
  assertSelectionRules(context);
  if (options.log) return { mode: 'log', data: { entries: readPruneLog({ homeDir: config.homeDir }) }, exitCode: 0 };
  const execute = Boolean(options.yes) && !options.dryRun;

  if (sub === 'maintenance') return collectMaintenance(context, config, execute);
  if (sub === 'trash') return collectTrash(context, config, execute);
  if (sub === 'apps') return collectApps(context, config, execute);

  const { items, totals } = await gather(sub, config);
  const selected = selectItems(items, options);
  const pruneOptions = removalOptions(config);
  if (!execute || selected.length === 0) {
    const plan = selected.length > 0 ? await pruneItems(selected, { ...pruneOptions, dryRun: true }) : [];
    return { mode: 'plan', data: { scannedAt: new Date(config.now).toISOString(), items, plan, totals }, exitCode: 0 };
  }
  const results = await pruneItems(selected, pruneOptions);
  return { mode: 'result', data: { results, ...summarize(results) }, exitCode: failed(results) };
}

function showResults(p, results) {
  const lines = results.map((result) => {
    const name = result.path ?? result.id;
    const how = result.method ? ` (${result.method})` : '';
    const size = sizeText({ bytes: result.freedBytes ?? result.bytes ?? 0 }).padStart(9);
    return `${result.status.padEnd(12)} ${size}  ${name}${how}${result.reason ? `  - ${result.reason}` : ''}`;
  });
  p.note(lines.join('\n'), 'Result');
  const summary = summarize(results);
  p.log.info(`Freed ${formatBytes(summary.freedBytes)}: ${summary.removed} removed, ${summary.skipped} skipped, ${summary.failed} failed. Details: dev prune --log`);
}

async function chooseAndRun(p, items, config, { title, preselectSafe }) {
  const choices = [];
  const shown = [];
  for (const item of items) {
    if (item.tier === 'safe' || item.tier === 'review') choices.push(item);
    else shown.push(item);
  }
  if (shown.length > 0) p.note(itemTable(shown.slice(0, 15)), 'Not offered (shown with the reason)');
  if (choices.length === 0) {
    p.log.info('Nothing to clean here.');
    return;
  }
  const picked = await p.multiselect({
    message: title,
    required: false,
    initialValues: preselectSafe ? choices.filter((item) => item.tier === 'safe').map((item) => item.id) : [],
    options: choices.map((item) => ({
      value: item.id,
      label: `${sizeText(item).padStart(9)}  ${describe(item)}`,
      hint: item.tier === 'review' ? `review: ${item.reasons[0] || ''}` : item.recreate,
    })),
  });
  if (p.isCancel(picked) || picked.length === 0) return;
  const selected = new Set(picked);
  const chosen = choices.filter((item) => selected.has(item.id));
  const total = chosen.reduce((sum, item) => sum + item.bytes, 0);
  const sure = await p.confirm({ message: `Remove ${chosen.length} item(s), about ${formatBytes(total)}? Review items go to the Trash.`, initialValue: false });
  if (p.isCancel(sure) || !sure) {
    p.log.info('Cancelled. Nothing was removed.');
    return;
  }
  const spin = p.spinner();
  spin.start('Cleaning');
  const results = await pruneItems(chosen, removalOptions(config));
  spin.stop('Done');
  showResults(p, results);
}

async function interactiveApps(context) {
  const { p } = context;
  const config = scanOptions(context);
  const planned = await planApp(config, context.positionals[1]);
  if (planned.mode === 'unsupported') {
    p.note(planned.hints.join('\n'), 'DevCmd does not uninstall apps on this system. Use the official command');
    return;
  }
  let { plan } = planned;
  if (!plan) {
    const name = await p.select({ message: 'Which app?', options: planned.apps.map((app) => ({ value: app.name, label: app.name, hint: app.bundleId || '' })) });
    if (p.isCancel(name)) return;
    ({ plan } = await planApp(config, name));
  }
  if (plan.refused) {
    p.log.error(`Cannot uninstall ${plan.app.name}: ${plan.refused}.`);
    return;
  }
  showAppPlan(p, plan, 'Uninstall plan');
  let includeUserData = false;
  if (plan.cask || plan.leftovers.some((entry) => !entry.selected && entry.confidence === 'exact')) {
    const message = plan.cask
      ? 'Also run Homebrew --zap? This can permanently delete saved data and files shared with other apps.'
      : 'Also remove your data for this app (Application Support, Containers)? That deletes its saved data.';
    const answer = await p.confirm({ message, initialValue: false });
    if (p.isCancel(answer)) return;
    includeUserData = answer === true;
  }
  const message = plan.cask
    ? `Run ${formatCommand(caskCommand(plan.cask, includeUserData))}?`
    : `Uninstall ${plan.app.name}? Files go to the Trash.`;
  const sure = await p.confirm({ message, initialValue: false });
  if (p.isCancel(sure) || !sure) {
    p.log.info('Cancelled. Nothing was removed.');
    return;
  }
  const results = await uninstallApp(plan, config, includeUserData);
  showResults(p, results);
}

async function interactiveMaintenance(context) {
  const { p } = context;
  const config = scanOptions(context);
  const tasks = listTasks(config).filter((task) => task.available);
  const id = await p.select({
    message: 'Maintenance task',
    options: tasks.map((task) => ({
      value: task.id,
      label: task.name,
      hint: `${task.needsAdmin ? 'asks for your password; ' : ''}${task.reversible ? 'can be undone' : 'cannot be undone'}`,
    })),
  });
  if (p.isCancel(id)) return;
  const task = tasks.find((candidate) => candidate.id === id);
  if (task.removeChildrenOf) {
    const { paths, refused } = planClear(task, config);
    if (paths.length === 0) {
      p.log.info(`Nothing to delete in ${task.removeChildrenOf}${refused.length ? `: ${refused.join('; ')}` : '.'}`);
      return;
    }
    p.note(paths.join('\n'), `${paths.length} item(s) in ${task.removeChildrenOf} would be deleted`);
  }
  p.note(`${task.does}\n${task.needsAdmin ? 'Needs administrator rights: sudo asks for your password; DevCmd never sees it.' : 'Runs as you.'}`, task.name);
  const sure = await p.confirm({ message: `Run "${task.name}"?`, initialValue: false });
  if (p.isCancel(sure) || !sure) return;
  const result = await runTask(task, {
    ...config,
    confirm: async (text) => {
      const answer = await p.confirm({ message: `Allow these commands to run with administrator rights?\n${text}`, initialValue: false });
      return answer === true;
    },
  });
  if (result.ok) p.log.success(result.results.length === 0 ? 'Nothing to do.' : 'Done.');
  else p.log.error(result.reason || 'The task failed.');
}

async function interactiveTrash(context) {
  const { p } = context;
  const config = scanOptions(context);
  const size = await trashSize({ homeDir: config.homeDir, platform: context.platform });
  p.log.info(size.known ? `The Trash holds ${formatBytes(size.bytes)}.` : `Trash size unknown. ${size.note}`);
  const sure = await p.confirm({ message: 'Empty the Trash? Everything in it is deleted for good.', initialValue: false });
  if (p.isCancel(sure) || !sure) {
    p.log.info('Cancelled. The Trash was not emptied.');
    return;
  }
  const result = await collectTrash({ ...context, positionals: ['trash'], options: { ...context.options, yes: true } }, config, true);
  if (result.data.emptied) p.log.success('The Trash is empty.');
  else p.log.error(result.data.reason || 'The Trash could not be emptied.');
}

async function runInteractive(context) {
  const { p, positionals } = context;
  let target = positionals[0];
  if (!target) {
    target = await p.select({
      message: 'What do you want to do?',
      options: [
        { value: 'analyze', label: 'Analyze', hint: 'see what takes space (read only)' },
        { value: 'caches', label: 'Clean tool caches', hint: 'npm, pip, Xcode DerivedData, ...' },
        { value: 'projects', label: 'Clean project folders', hint: 'node_modules, build output' },
        { value: 'browsers', label: 'Clean browser caches', hint: 'not profiles or passwords; Trash' },
        { value: 'app-caches', label: 'Clean app caches and logs', hint: 'you choose each one; Trash' },
        { value: 'apps', label: 'Uninstall an app', hint: 'macOS, Trash or Homebrew' },
        { value: 'trash', label: 'Empty the Trash', hint: 'deletes for good' },
        { value: 'maintenance', label: 'Maintenance', hint: 'a few tasks, some need your password' },
      ],
    });
    if (p.isCancel(target)) return;
  }
  if (target === 'analyze') {
    await require('./disk').handleDisk({ ...context, options: { ...context.options, top: false }, positionals: [] });
  } else if (target === 'apps') {
    await interactiveApps({ ...context, positionals: ['apps', ...positionals.slice(1)] });
  } else if (target === 'maintenance') {
    await interactiveMaintenance(context);
  } else if (target === 'trash') {
    await interactiveTrash(context);
  } else {
    const spin = p.spinner();
    spin.start('Looking for things to clean');
    const config = scanOptions(context);
    const { items } = await gather(target, config);
    spin.stop(`Found ${items.length} item(s)`);
    const trashOnly = ['app-caches', 'browsers'].includes(target);
    await chooseAndRun(p, items, config, {
      title: trashOnly ? 'Choose what to move to the Trash' : 'Choose what to clean (safe items are ticked)',
      preselectSafe: !trashOnly,
    });
  }
}

function showCollected(p, { mode, data }) {
  if (mode === 'log') {
    p.note(data.entries.length ? data.entries.map((entry) => `${entry.at}  ${String(entry.result).padEnd(8)} ${entry.path ?? entry.id}  ${entry.method ?? ''}`).join('\n') : 'The deletion log is empty.', 'Deletion log');
  } else if (mode === 'plan') {
    if (data.items.length > 0) p.note(itemTable(data.items.slice(0, 40)), 'What dev prune found');
    if (data.plan.length > 0) showResults(p, data.plan);
    p.log.info('Nothing was removed. To remove: dev prune --only <id|path> --yes, or --all-safe --yes. Interactive: run dev prune in a terminal.');
  } else if (mode === 'result' || mode === 'app-result') {
    showResults(p, data.results);
  } else if (mode === 'maintenance') {
    const text = data.tasks
      ? data.tasks.map((task) => `${task.id.padEnd(26)} ${task.name}${task.needsAdmin ? '  [needs administrator rights]' : ''}`).join('\n')
      : data.results.map((entry) => `${entry.status}  ${entry.id}${entry.reason ? `  - ${entry.reason}` : ''}`).join('\n');
    p.note(text, 'Maintenance');
  } else if (mode === 'trash') {
    if (data.dryRun) p.note(`${data.known ? `The Trash holds ${formatBytes(data.bytes)}.` : `Trash size unknown. ${data.note}`}\nTo empty it for good: dev prune trash --yes${data.command ? `\n(runs: ${data.command.executable} ${data.command.args.join(' ')})` : ''}`, 'Trash');
    else p.log[data.emptied ? 'success' : 'error'](data.emptied ? 'The Trash is empty.' : data.reason);
  } else if (mode === 'apps') {
    p.note(data.apps.map((app) => `${app.name}  ${app.bundleId ?? ''}`).join('\n'), 'Installed apps. Plan one with: dev prune apps <name>');
  } else if (mode === 'app-plan') {
    showAppPlan(p, data, 'Uninstall plan (nothing removed)');
    if (!data.refused) p.log.info(`To uninstall: dev prune apps "${data.app.name}" --yes`);
  } else if (mode === 'unsupported') {
    p.note(data.hints.join('\n'), 'DevCmd does not uninstall apps on this system. Use the official command');
  }
}

async function handlePrune(context) {
  const { p, options } = context;
  const selecting = options.dryRun || options.yes || options.only?.length || options.allSafe || options.log;
  if ((context.isTTY ?? (process.stdout.isTTY && process.stdin.isTTY)) && !selecting) {
    assertSelectionRules(context);
    await runInteractive(context);
    p.outro('Done.');
    return 0;
  }
  const result = await collectPrune(context);
  showCollected(p, result);
  p.outro('Done.');
  return result.exitCode;
}

module.exports = { collectPrune, handlePrune };
