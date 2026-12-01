import Dexie, { type Table } from 'dexie';
import type { Category, Marker, Part, Plan, PlanRevision, Project, Structure } from './types';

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
  plans!: Table<Plan, string>;
  planRevisions!: Table<PlanRevision, string>;
  markers!: Table<Marker, string>;

  constructor() {
    super('sbau-akte');
    this.version(1).stores({
      projects: 'id, updatedAt, deletedAt',
      structures: 'id, projectId',
      parts: 'id, projectId, structureId, categoryId',
      categories: 'id, scope, projectId, parentId',
    });
    this.version(2).stores({
      plans: 'id, projectId, *structureIds, *partIds',
      planRevisions: 'id, planId',
      markers: 'id, projectId, planId, targetId',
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

/** Verweise auf geloeschte Bauwerke/Bauteile aus Markierungen und Planzuordnungen entfernen. */
async function removeRefs(ids: string[]): Promise<void> {
  const set = new Set(ids);
  await db.markers.filter((m) => set.has(m.targetId)).delete();
  await db.plans
    .filter((p) => p.structureIds.some((i) => set.has(i)) || p.partIds.some((i) => set.has(i)))
    .modify((p) => {
      p.structureIds = p.structureIds.filter((i) => !set.has(i));
      p.partIds = p.partIds.filter((i) => !set.has(i));
    });
}

const ALL = () => [db.structures, db.parts, db.markers, db.plans];

/** Bauwerk samt Bauteilen, Markierungen und Planzuordnungen atomar loeschen. */
export async function deleteStructure(id: string): Promise<void> {
  await db.transaction('rw', ALL(), async () => {
    const partIds = (await db.parts.where('structureId').equals(id).primaryKeys()) as string[];
    await removeRefs([id, ...partIds]);
    await db.parts.bulkDelete(partIds);
    await db.structures.delete(id);
  });
}

export async function deletePart(id: string): Promise<void> {
  await db.transaction('rw', ALL(), async () => {
    await removeRefs([id]);
    await db.parts.delete(id);
  });
}

export const isPdf = (f: File): boolean => f.type === 'application/pdf' || /\.pdf$/i.test(f.name);

function makeRevision(planId: string, file: File, label: string, date: string): PlanRevision {
  return {
    id: uid(), planId, label, date, name: file.name,
    mime: isPdf(file) ? 'application/pdf' : file.type || 'image/png',
    blob: file, createdAt: Date.now(),
  };
}

export async function createPlan(
  base: Omit<Plan, 'activeRevisionId' | 'kind'>, file: File, label: string,
): Promise<void> {
  const rev = makeRevision(base.id, file, label, base.date);
  await db.transaction('rw', [db.plans, db.planRevisions], async () => {
    await db.planRevisions.add(rev);
    await db.plans.add({ ...base, kind: isPdf(file) ? 'pdf' : 'image', activeRevisionId: rev.id });
  });
}

/** Neue Revision mit eigener Originaldatei; wird sofort aktiv. Markierungen bleiben erhalten. */
export async function addRevision(plan: Plan, file: File, label: string, date: string): Promise<void> {
  const rev = makeRevision(plan.id, file, label, date);
  await db.transaction('rw', [db.plans, db.planRevisions], async () => {
    await db.planRevisions.add(rev);
    await db.plans.update(plan.id, { activeRevisionId: rev.id, kind: isPdf(file) ? 'pdf' : 'image' });
  });
}

export async function deletePlan(id: string): Promise<void> {
  await db.transaction('rw', [db.plans, db.planRevisions, db.markers], async () => {
    await db.markers.where('planId').equals(id).delete();
    await db.planRevisions.where('planId').equals(id).delete();
    await db.plans.delete(id);
  });
}
