import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import type { Project } from '../types';

export function Dashboard({ project }: { project: Project }) {
  const nS = useLiveQuery(() => db.structures.where('projectId').equals(project.id).count(), [project.id]);
  const nP = useLiveQuery(() => db.parts.where('projectId').equals(project.id).count(), [project.id]);
  const rows: [string, string][] = [
    ['Kostenstelle', project.costCenter], ['Vertragsnummer', project.contractNo],
    ['Bauherr', project.client], ['Auftragnehmer', project.contractor], ['Ort', project.place],
    ['Beginn', project.start], ['Ende', project.end], ['Ansprechpartner', project.contact],
  ];
  return (
    <section>
      <h2>{project.name}</h2>
      <div className="stats">
        <div><b>{nS ?? 0}</b><span>Bauwerke</span></div>
        <div><b>{nP ?? 0}</b><span>Bauteile</span></div>
      </div>
      <dl className="facts">
        {rows.filter(([, v]) => v).map(([k, v]) => (<div key={k}><dt>{k}</dt><dd>{v}</dd></div>))}
      </dl>
      {project.description && <p>{project.description}</p>}
      <p className="empty">Dokumentationsstand, Nachweise und Abrechnung erscheinen hier, sobald die zugehörigen Bereiche umgesetzt sind.</p>
    </section>
  );
}
