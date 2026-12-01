// Crafting and the inventory: five recipes, a chain where each answer unlocks
// the next danger's answer. The HUD shows the next recipe with have/need
// counts so the chain is visible, never hidden in a menu.
import { CAMP, RECIPES } from './config.js';

/** Fresh inventory: empty hands, an unlit camp, nothing built. */
export function createInventory() {
  return {
    wood: 0, stone: 0, berry: 0, fiber: 0, meat: 0, cooked: 0,
    axe: 0, torch: 0,
  };
}

/** Fresh structures: the camp starts as an unlit stone ring. */
export function createStructures() {
  return { campfire: false, palisade: false, beacon: false, beaconLit: false };
}

/** The next recipe the player has not crafted yet, or null when done. */
export function nextRecipe(inventory, structures) {
  for (const recipe of RECIPES) {
    if (recipe.id === 'axe' && inventory.axe > 0) continue;
    if (recipe.id === 'campfire' && structures.campfire) continue;
    if (recipe.id === 'torch' && inventory.torch > 0) continue;
    if (recipe.id === 'palisade' && structures.palisade) continue;
    if (recipe.id === 'beacon' && structures.beacon) continue;
    return recipe;
  }
  return null;
}

/** Can the player afford this recipe right now? */
export function canAfford(inventory, recipe) {
  for (const [key, need] of Object.entries(recipe.cost)) {
    if ((inventory[key] ?? 0) < need) return false;
  }
  return true;
}

/** What is missing for this recipe, as "2 stone" style fragments. */
export function missingFor(inventory, recipe) {
  const parts = [];
  for (const [key, need] of Object.entries(recipe.cost)) {
    const have = inventory[key] ?? 0;
    if (have < need) parts.push(`${need - have} ${key}`);
  }
  return parts;
}

/** The cost as a readable line: "wood 2/5 · stone 1/3". */
export function costText(inventory, recipe) {
  return Object.entries(recipe.cost).map(([k, n]) => `${k} ${inventory[k] ?? 0}/${n}`).join(' · ');
}

/**
 * Craft a recipe: deduct the cost, apply the effect. Returns a popup string,
 * or null when the recipe cannot be crafted (already built / cannot afford).
 */
export function craft(state, recipeId) {
  const recipe = RECIPES.find((r) => r.id === recipeId);
  if (!recipe) return null;
  const inv = state.inventory;
  const st = state.structures;
  if (recipeId === 'axe' && inv.axe > 0) return null;
  if (recipeId === 'campfire' && st.campfire) return null;
  if (recipeId === 'torch' && inv.torch > 0) return null;
  if (recipeId === 'palisade' && st.palisade) return null;
  if (recipeId === 'beacon' && st.beacon) return null;
  if (!canAfford(inv, recipe)) return null;
  for (const [key, need] of Object.entries(recipe.cost)) inv[key] -= need;
  if (recipeId === 'axe') inv.axe = 1;
  else if (recipeId === 'campfire') st.campfire = true;
  else if (recipeId === 'torch') { inv.torch = 1; state.flags.torchLit = true; }
  else if (recipeId === 'palisade') st.palisade = true;
  else if (recipeId === 'beacon') st.beacon = true;
  return `CRAFTED ${recipe.name.toUpperCase()}`;
}

/** Light the beacon: only on Day 5 does it call the rescue. */
export function lightBeacon(state) {
  if (!state.structures.beacon || state.structures.beaconLit) return null;
  if (state.clock.day < 5) return 'THE BEACON CAN ONLY BE LIT ON DAY 5';
  state.structures.beaconLit = true;
  return 'BEACON LIT — RESCUE IS COMING';
}

/** Cook raw meat at a lit campfire: one meat becomes one cooked meal. */
export function cookAtFire(state) {
  if (!state.structures.campfire) return null;
  const p = state.player;
  if (state.inventory.meat <= 0) return null;
  if (Math.hypot(p.x - CAMP.x, p.y - CAMP.y) > 200) return null;
  state.inventory.meat -= 1;
  state.inventory.cooked += 1;
  return 'COOKED MEAT +1';
}
