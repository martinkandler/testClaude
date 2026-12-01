import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Plus, Search, HardHat } from 'lucide-react';
import { db, emptyProject } from '../db';
import { ProjectForm } from './ProjectForm';

export function Home({ onOpen }: { onOpen: (id: string) => void }) {
  const [q, setQ] = useState('');
  const [creating, setCreating] = useState(false);
  const projects = useLiveQuery(() => db.projects.orderBy('updatedAt').reverse().toArray(), []);
  const list = (projects ?? [])
    .filter((p) => !p.deletedAt)
    .filter((p) => `${p.name} ${p.place} ${p.client} ${p.contractNo}`.toLowerCase().includes(q.toLowerCase()));

  return (
    <main className="home">
      <header className="brand">
        <HardHat size={44} aria-hidden />
        <div>
          <h1>sbau.akte</h1>
          <p>Baustellenakte für den Ingenieurbau. Alle Daten bleiben lokal in diesem Browser.</p>
        </div>
      </header>

      <h2>Meine Bauvorhaben</h2>
      <div className="row">
        <label className="search">
          <Search size={16} aria-hidden />
          <input placeholder="Bauvorhaben suchen" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <button className="btn primary" onClick={() => setCreating(true)}><Plus size={16} aria-hidden /> Neues Bauvorhaben</button>
        <button className="btn" disabled title="Folgt in Phase 5">Sicherung importieren</button>
        <button className="btn" disabled title="Folgt in Phase 5">Musterprojekt öffnen</button>
      </div>

      {projects && list.length === 0 && (
        <p className="empty">Noch kein Bauvorhaben vorhanden. Lege das erste mit „Neues Bauvorhaben“ an.</p>
      )}
      <div className="cards">
        {list.map((p) => (
          <button key={p.id} className="card" onClick={() => onOpen(p.id)}>
            <strong>{p.name}</strong>
            <span>{[p.place, p.client].filter(Boolean).join(', ') || 'Keine Angaben'}</span>
            <small>{p.costCenter && `Kostenstelle ${p.costCenter}`}</small>
          </button>
        ))}
      </div>

      <section className="info">
        <h3>Stand 0.40.8 (Phase 1)</h3>
        <p>Projekte, Bauwerke, Bauteile und Kategorien sind nutzbar. Pläne, Fotos, LV und Abrechnung folgen in den nächsten Phasen.</p>
      </section>

      {creating && (
        <ProjectForm initial={emptyProject()} isNew onDone={(id) => { setCreating(false); if (id) onOpen(id); }} />
      )}
    </main>
  );
}
