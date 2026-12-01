import Dexie, { type Table } from 'dexie';
import type { Category, Part, Project, Structure } from './types';

export const PART_CATEGORIES = [
  'Ingenieurbau', 'Stahlbau', 'Erdbau', 'Spezialtiefbau', 'Gleisbau',
  'Hochbau', 'Entwässerung', 'Elektrotechnik', 'Außenanlagen', 'Sonstiges',
];

export const uid = (): string => crypto.randomUUID();

class AkteDB extends Dexie {
  projects!: Table<Project, string>;
  structures!: Table<Structure, string>;
  parts!: Table<Part, string>;
  categories!: Table<Category, string>;

  constructor() {
    super('sbau-akte');
    this.version(1).stores({
      projects: 'id, updatedAt, deletedAt',
      structures: 'id, projectId',
      parts: 'id, projectId, structureId, categoryId',
      categories: 'id, scope, projectId, parentId',
    });
  }
}

export const db = new AkteDB();

/** Globale Standardkategorien einmalig anlegen (idempotent). */
export async function seedDefaults(): Promise<void> {
  await db.transaction('rw', db.categories, async () => {
    if ((await db.categories.where('scope').equals('part').count()) > 0) return;
    await db.categories.bulkAdd(
      PART_CATEGORIES.map((name) => ({ id: uid(), scope: 'part' as const, name })),
    );
  });
}

export function emptyProject(): Project {
  const now = Date.now();
  return {
    id: uid(), name: '', costCenter: '', contractNo: '', client: '', contractor: '',
    place: '', start: '', end: '', contact: '', description: '', notes: '',
    hiddenCategoryIds: [], createdAt: now, updatedAt: now,
  };
}

/** Projekt in den Papierkorb (weich geloescht, Daten bleiben erhalten). */
export const trashProject = (id: string) =>
  db.projects.update(id, { deletedAt: Date.now(), updatedAt: Date.now() });

/** Bauwerk samt zugehoeriger Bauteile atomar loeschen. */
export async function deleteStructure(id: string): Promise<void> {
  await db.transaction('rw', db.structures, db.parts, async () => {
    await db.parts.where('structureId').equals(id).delete();
    await db.structures.delete(id);
  });
}
