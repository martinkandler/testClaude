import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowLeft, Pencil, Trash2 } from 'lucide-react';
import { db, trashProject } from './db';
import { Home } from './components/Home';
import { Dashboard } from './components/Dashboard';
import { Structures } from './components/Structures';
import { Parts } from './components/Parts';
import { Settings } from './components/Settings';
import { ProjectForm } from './components/ProjectForm';
import { Confirm } from './components/Modal';

type Area = 'dashboard' | 'structures' | 'parts' | 'settings';

const AREAS: { id: string; label: string; phase?: number }[] = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'viewer', label: 'Planviewer', phase: 2 },
  { id: 'plans', label: 'Planverwaltung', phase: 2 },
  { id: 'existing', label: 'Bestandsplanung', phase: 3 },
  { id: 'structures', label: 'Bauwerke' },
  { id: 'parts', label: 'Bauteile' },
  { id: 'photos', label: 'Fotodokumentation', phase: 3 },
  { id: 'qs', label: 'Qualitätsnachweise', phase: 3 },
  { id: 'evidence', label: 'Nachweisübersicht', phase: 3 },
  { id: 'doc', label: 'Gesamtdokumentation', phase: 3 },
  { id: 'lv', label: 'Leistungsverzeichnis (LV)', phase: 4 },
  { id: 'billing', label: 'Abrechnung', phase: 4 },
  { id: 'settings', label: 'Projekteinstellungen' },
];

export default function App() {
  const [projectId, setProjectId] = useState<string | null>(null);
  const [area, setArea] = useState<Area>('dashboard');
  const [editing, setEditing] = useState(false);
  const [trashing, setTrashing] = useState(false);
  const project = useLiveQuery(() => (projectId ? db.projects.get(projectId) : undefined), [projectId]);

  if (!projectId) return <Home onOpen={(id) => { setArea('dashboard'); setProjectId(id); }} />;
  if (!project) return <main className="home"><p>Projekt wird geladen …</p></main>;

  return (
    <div className="shell">
      <header className="bar">
        <button className="btn icon" aria-label="Zurück zur Projektliste" title="Zurück" onClick={() => setProjectId(null)}><ArrowLeft size={18} /></button>
        <span className="ver">v{__APP_VERSION__}</span>
        <strong className="title">{project.name}</strong>
        <select aria-label="Bereich" value={area} onChange={(e) => setArea(e.target.value as Area)}>
          {AREAS.map((a) => (
            <option key={a.id} value={a.id} disabled={!!a.phase}>{a.label}{a.phase ? ` (Phase ${a.phase})` : ''}</option>
          ))}
        </select>
        <button className="btn icon" aria-label="Projekt bearbeiten" title="Projekt bearbeiten" onClick={() => setEditing(true)}><Pencil size={18} /></button>
        <button className="btn icon" aria-label="Projekt in den Papierkorb" title="In den Papierkorb" onClick={() => setTrashing(true)}><Trash2 size={18} /></button>
      </header>
      <main className="content">
        {area === 'dashboard' && <Dashboard project={project} />}
        {area === 'structures' && <Structures projectId={project.id} />}
        {area === 'parts' && <Parts project={project} />}
        {area === 'settings' && <Settings project={project} />}
      </main>
      {editing && <ProjectForm initial={project} isNew={false} onDone={() => setEditing(false)} />}
      {trashing && (
        <Confirm title="Projekt in den Papierkorb?" text={`„${project.name}“ verschwindet aus der Projektliste. Die Daten bleiben gespeichert.`}
          confirmLabel="In den Papierkorb" onClose={() => setTrashing(false)}
          onConfirm={() => { void trashProject(project.id); setTrashing(false); setProjectId(null); }} />
      )}
    </div>
  );
}
