import type { Category } from "./categories";

export type CategoryBranch = {
  category: Category;
  children: CategoryBranch[];
  ids: string[];
};

export function buildCategoryTree(categories: Category[]): CategoryBranch[] {
  const ids = new Set(categories.map(category => category.id));
  const childrenByParent = new Map<string | null, Category[]>();
  for (const category of categories) {
    const parent = category.parentId && ids.has(category.parentId) ? category.parentId : null;
    const siblings = childrenByParent.get(parent) ?? [];
    siblings.push(category);
    childrenByParent.set(parent, siblings);
  }

  const visited = new Set<string>();
  function branch(category: Category): CategoryBranch {
    visited.add(category.id);
    const children = (childrenByParent.get(category.id) ?? []).filter(child => !visited.has(child.id)).map(branch);
    return { category, children, ids: [category.id, ...children.flatMap(child => child.ids)] };
  }
  return (childrenByParent.get(null) ?? []).map(branch);
}

export function toggleCategory(selected: readonly string[], branch: CategoryBranch, ancestors: readonly string[]): string[] {
  const next = new Set(selected);
  if (branch.ids.every(id => next.has(id))) {
    for (const id of [...branch.ids, ...ancestors]) next.delete(id);
  } else {
    for (const id of branch.ids) next.add(id);
  }
  return [...next];
}
