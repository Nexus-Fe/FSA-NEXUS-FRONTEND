import assert from "node:assert/strict";
import test from "node:test";
import { buildCategoryTree, toggleCategory } from "../src/features/catalog/category-selection.ts";

test("parent toggles all descendants and a child deselection removes its selected ancestors", () => {
  const [parent, other] = buildCategoryTree([
    { id: "parent", name: "Cha" }, { id: "a", name: "A", parentId: "parent" },
    { id: "nested", name: "Con", parentId: "parent" }, { id: "b", name: "B", parentId: "nested" },
    { id: "other", name: "Khác" },
  ]);
  const nested = parent.children[1];
  const leaf = nested.children[0];
  const selected = toggleCategory([], parent, []);
  assert.deepEqual(selected, ["parent", "a", "nested", "b"]);
  assert.deepEqual(toggleCategory(selected, parent, []), []);
  assert.deepEqual(toggleCategory(selected, leaf, ["parent", "nested"]), ["a"]);
  assert.deepEqual(toggleCategory([], leaf, ["parent", "nested"]), ["b"]);
  assert.deepEqual(toggleCategory(selected, other, []), ["parent", "a", "nested", "b", "other"]);
});
