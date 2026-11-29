import { ARCHETYPES, BASE_CLASSES } from './archetypes';
import { MATERIALS } from './materials';
import { OPERATORS } from './operators';
import { STAGES } from './stages';
import type { ArchetypeDef, BaseClassDef, BaseClassId, MaterialDef, OperatorDef, StageDef } from './types';

interface ContentDefinitions {
  baseClass: BaseClassDef;
  archetype: ArchetypeDef;
  operator: OperatorDef;
  stage: StageDef;
  material: MaterialDef;
}

type ContentKind = keyof ContentDefinitions;

export interface ContentConflict {
  kind: ContentKind;
  id: string;
  registeredSource: string;
  attemptedSource: string;
}

interface Registration<T> {
  definition: T;
  source: string;
}

export class ContentRegistry {
  private readonly entries: { [K in ContentKind]: Map<string, Registration<ContentDefinitions[K]>> } = {
    baseClass: new Map(),
    archetype: new Map(),
    operator: new Map(),
    stage: new Map(),
    material: new Map(),
  };
  private readonly conflicts: ContentConflict[] = [];

  private register<K extends ContentKind>(
    kind: K,
    definition: ContentDefinitions[K],
    source: string,
    validate?: () => void,
  ): boolean {
    const entries = this.entries[kind];
    const registered = entries.get(definition.id);
    if (registered) {
      this.conflicts.push({
        kind,
        id: definition.id,
        registeredSource: registered.source,
        attemptedSource: source,
      });
      return false;
    }

    validate?.();
    entries.set(definition.id, { definition, source });
    return true;
  }

  registerBaseClass(definition: BaseClassDef, source = 'external'): boolean {
    return this.register('baseClass', definition, source);
  }

  registerArchetype(definition: ArchetypeDef, source = 'external'): boolean {
    return this.register('archetype', definition, source, () => {
      if (!this.getBaseClass(definition.baseClassId)) {
        throw new Error(`Unknown base class "${definition.baseClassId}" for archetype "${definition.id}"`);
      }
    });
  }

  registerOperator(definition: OperatorDef, source = 'external'): boolean {
    return this.register('operator', definition, source, () => {
      if (!definition.archetypeId) return;
      const archetype = this.getArchetype(definition.archetypeId);
      if (!archetype) {
        throw new Error(`Unknown archetype "${definition.archetypeId}" for operator "${definition.id}"`);
      }
      if (archetype.baseClassId !== definition.role && this.isBuiltInRole(archetype.baseClassId)) {
        throw new Error(`Archetype "${archetype.id}" does not match operator role "${definition.role}"`);
      }
    });
  }

  registerStage(definition: StageDef, source = 'external'): boolean {
    return this.register('stage', definition, source);
  }

  registerMaterial(definition: MaterialDef, source = 'external'): boolean {
    return this.register('material', definition, source);
  }

  private isBuiltInRole(id: BaseClassId): boolean {
    return BASE_CLASSES.some((definition) => definition.id === id);
  }

  getBaseClass(id: BaseClassId): BaseClassDef | undefined {
    return this.entries.baseClass.get(id)?.definition;
  }

  getArchetype(id: string): ArchetypeDef | undefined {
    return this.entries.archetype.get(id)?.definition;
  }

  getOperator(id: string): OperatorDef | undefined {
    return this.entries.operator.get(id)?.definition;
  }

  getStage(id: string): StageDef | undefined {
    return this.entries.stage.get(id)?.definition;
  }

  getMaterial(id: string): MaterialDef | undefined {
    return this.entries.material.get(id)?.definition;
  }

  list<K extends ContentKind>(kind: K): ContentDefinitions[K][] {
    return Array.from(this.entries[kind].values(), ({ definition }) => definition);
  }

  unregisterBySource(source: string): number {
    if (source === 'builtin') return 0;
    let removed = 0;
    for (const kind of Object.keys(this.entries) as ContentKind[]) {
      for (const [id, entry] of this.entries[kind].entries()) {
        if (entry.source === source) {
          this.entries[kind].delete(id);
          removed += 1;
        }
      }
    }
    return removed;
  }

  clearExternal(): void {
    for (const kind of Object.keys(this.entries) as ContentKind[]) {
      for (const [id, entry] of this.entries[kind].entries()) {
        if (entry.source !== 'builtin') {
          this.entries[kind].delete(id);
        }
      }
    }
    this.conflicts.length = 0;
  }

  listConflicts(): ContentConflict[] {
    return this.conflicts.map((conflict) => ({ ...conflict }));
  }

  getOperatorsByRole(role: BaseClassId): OperatorDef[] {
    return this.list('operator').filter((operator) =>
      operator.role === role || (
        operator.archetypeId && this.getArchetype(operator.archetypeId)?.baseClassId === role
      ),
    );
  }

  getOperatorsByArchetype(archetypeId: string): OperatorDef[] {
    return this.list('operator').filter((operator) => operator.archetypeId === archetypeId);
  }
}

export function createContentRegistry(): ContentRegistry {
  const registry = new ContentRegistry();
  for (const definition of BASE_CLASSES) registry.registerBaseClass(definition, 'builtin');
  for (const definition of ARCHETYPES) registry.registerArchetype(definition, 'builtin');
  for (const definition of OPERATORS) registry.registerOperator(definition, 'builtin');
  for (const definition of STAGES) registry.registerStage(definition, 'builtin');
  for (const definition of MATERIALS) registry.registerMaterial(definition, 'builtin');
  return registry;
}

export const defaultContentRegistry = createContentRegistry();
