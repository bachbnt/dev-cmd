// Copyright (c) 2026 bachbnt

const os = require('os');
const path = require('path');
const builtInRecipes = require('./built-ins.json');
const { createFileLoaders } = require('../registry/files');
const { validateRecipe } = require('./schema');

function attachSource(recipe, source, baseDir) {
  return { ...recipe, source, baseDir };
}

function loadBuiltInRecipes() {
  return builtInRecipes.map((recipe) => attachSource(validateRecipe(recipe), 'built-in', __dirname));
}

const { loadDirectory: loadRecipeDirectory, loadFile: loadRecipeFile } = createFileLoaders({
  noun: 'recipe',
  validate: validateRecipe,
  attach: attachSource,
});

function createRegistry(recipes) {
  const registry = new Map();
  for (const recipe of recipes) registry.set(recipe.name, recipe);
  const claimed = new Set();
  for (const recipe of registry.values()) {
    if (!recipe.aliases) continue;
    // A user may already have a recipe named after a built-in alias.
    const aliases = recipe.aliases.filter((alias) => !registry.has(alias));
    for (const alias of aliases) {
      if (claimed.has(alias)) throw new Error(`Duplicate recipe alias: ${alias}`);
      claimed.add(alias);
    }
    registry.set(recipe.name, { ...recipe, aliases });
  }
  return registry;
}

function resolveRecipe(registry, name) {
  if (registry.has(name)) return registry.get(name);
  for (const recipe of registry.values()) {
    if (recipe.aliases?.includes(name)) return recipe;
  }
}

function loadRecipeRegistry(options = {}) {
  const home = options.home || os.homedir();
  const userDirectory = options.userDirectory || path.join(home, '.devcmd', 'recipes');
  const builtIns = options.builtIns || loadBuiltInRecipes();
  const userRecipes = options.includeUser === false
    ? []
    : loadRecipeDirectory(userDirectory, 'user', options);
  return createRegistry([...builtIns, ...userRecipes]);
}

function getRecipeDefinitions(registry) {
  return Object.fromEntries(
    [...registry.entries()].map(([name, recipe]) => [name, {
      description: recipe.description,
      aliases: recipe.aliases || [],
      inputs: recipe.inputs || {},
      capabilities: recipe.capabilities || {},
      source: recipe.source,
    }])
  );
}

module.exports = {
  createRegistry,
  getRecipeDefinitions,
  loadBuiltInRecipes,
  loadRecipeDirectory,
  loadRecipeFile,
  loadRecipeRegistry,
  resolveRecipe,
};
