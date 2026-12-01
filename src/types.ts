export type CategoryScope = 'part' | 'plan' | 'qs';

export interface Project {
  id: string;
  name: string;
  costCenter: string;
  contractNo: string;
  client: string;
  contractor: string;
  place: string;
  start: string;
  end: string;
  contact: string;
  description: string;
  notes: string;
  hiddenCategoryIds: string[];
  createdAt: number;
  updatedAt: number;
  deletedAt?: number;
}

export interface Structure {
  id: string;
  projectId: string;
  name: string;
  short: string;
  description: string;
}

export interface Part {
  id: string;
  projectId: string;
  structureId: string;
  name: string;
  short: string;
  categoryId: string;
  description: string;
}

export interface Category {
  id: string;
  scope: CategoryScope;
  name: string;
  parentId?: string; // Ordner-Hierarchie (Plan-/QS-Ablage)
  projectId?: string; // leer = globaler Standardwert
}
