// Finds the module a device asks for in its settings: the home's own first, then the project's, else the general one.

import { ownModules } from '../home/modules.ts';

export function moduleFinder<M extends { id: string }>(kind: string, modules: readonly M[], general: M) {
  return (id: string | undefined): M => {
    if (!id) return general;
    const found = (ownModules(kind) as unknown as M[]).find((module) => module.id === id) ?? modules.find((module) => module.id === id);
    if (!found) console.warn(`There is no ${kind} module "${id}": using the basics`);
    return found ?? general;
  };
}
