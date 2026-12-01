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

export type PlanLevel = 'Übersicht' | 'Bauwerk' | 'Bauteil' | 'Detail';

export interface Plan {
  id: string;
  projectId: string;
  title: string;
  number: string;
  level: PlanLevel;
  planType: string;
  status: string; // Entwurf, Vorabzug, Freigegeben, Archiviert
  date: string;
  categoryId: string;
  structureIds: string[];
  partIds: string[];
  activeRevisionId: string;
  kind: 'pdf' | 'image';
}

export interface PlanRevision {
  id: string;
  planId: string;
  label: string;
  date: string;
  name: string;
  mime: string;
  blob: Blob;
  createdAt: number;
}

export interface Pt { x: number; y: number }

/** Koordinaten in Planeinheiten (PDF-Punkte bzw. Bildpixel), unabhaengig von Zoom. */
export interface Marker {
  id: string;
  projectId: string;
  planId: string;
  page: number;
  shape: 'pin' | 'polygon';
  targetType: 'structure' | 'part';
  targetId: string;
  points: Pt[];
  color: string;
  opacity: number;
}
