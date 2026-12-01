import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Plus, Pencil, Trash2 } from 'lucide-react';
import { db, deletePart, uid } from '../db';
import type { Category, Part, Project } from '../types';
import { Confirm, Modal } from './Modal';

function usePartCategories(project: Project): Category[] {
  const all = useLiveQuery(() => db.categories.where('scope').equals('part').toArray(), []);
  return (all ?? []).filter(
    (c) => (!c.projectId || c.projectId === project.id) && !project.hiddenCategoryIds.includes(c.id),
  );
}

export function Parts({ project }: { project: Project }) {
  const projectId = project.id;
  const parts = useLiveQuery(() => db.parts.where('projectId').equals(projectId).toArray(), [projectId]);
  const structures = useLiveQuery(() => db.structures.where('projectId').equals(projectId).sortBy('name'), [projectId]);
  const cats = usePartCategories(project);
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [edit, setEdit] = useState<Part | null>(null);
  const [del, setDel] = useState<Part | null>(null);

  const sName = (id: string) => structures?.find((s) => s.id === id)?.name ?? '–';
  const cName = (id: string) => cats.find((c) => c.id === id)?.name ?? '–';
  const shown = (parts ?? [])
    .filter((p) => (!cat || p.categoryId === cat) && `${p.name} ${p.short} ${cName(p.categoryId)}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => a.name.localeCompare(b.name, 'de'));

  const create = () => {
    if (!structures?.length) return;
    setEdit({ id: uid(), projectId, structureId: structures[0].id, name: '', short: '', categoryId: cats[0]?.id ?? '', description: '' });
  };

  return (
    <section>
      <div className="row between">
        <h2>Bauteile</h2>
        <button className="btn primary" disabled={!structures?.length} onClick={create}><Plus size={16} aria-hidden /> Bauteil anlegen</button>
      </div>
      {structures?.length === 0 && <p className="empty">Lege zuerst ein Bauwerk an. Bauteile gehören immer zu einem Bauwerk.</p>}
      <div className="row">
        <input placeholder="Nach Name oder Kategorie suchen" value={q} onChange={(e) => setQ(e.target.value)} />
        <select aria-label="Kategorie filtern" value={cat} onChange={(e) => setCat(e.target.value)}>
          <option value="">Alle Kategorien</option>
          {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </div>
      <ul className="list">
        {shown.map((p) => (
          <li key={p.id}>
            <div>
              <strong>{p.name}</strong> {p.short && <code>{p.short}</code>}
              <small>{sName(p.structureId)} · {cName(p.categoryId)}</small>
            </div>
            <div className="row">
              <button className="btn icon" aria-label="Bauteil bearbeiten" title="Bearbeiten" onClick={() => setEdit(p)}><Pencil size={16} /></button>
              <button className="btn icon" aria-label="Bauteil löschen" title="Löschen" onClick={() => setDel(p)}><Trash2 size={16} /></button>
            </div>
          </li>
        ))}
      </ul>

      {edit && <PartForm value={edit} structures={structures ?? []} cats={cats} onClose={() => setEdit(null)} />}
      {del && (
        <Confirm
          title="Bauteil löschen?"
          text={`„${del.name}“ wird endgültig gelöscht. Spätere Zuordnungen von Plänen, Fotos und Nachweisen zu diesem Bauteil entfallen.`}
          confirmLabel="Löschen"
          onClose={() => setDel(null)}
          onConfirm={() => { void deletePart(del.id); setDel(null); }}
        />
      )}
    </section>
  );
}

interface FormProps {
  value: Part; structures: { id: string; name: string }[]; cats: Category[]; onClose: () => void;
}

function PartForm({ value, structures, cats, onClose }: FormProps) {
  const [p, setP] = useState(value);
  const [err, setErr] = useState('');
  const save = async () => {
    if (!p.name.trim()) { setErr('Bitte einen Namen eingeben.'); return; }
    await db.parts.put({ ...p, name: p.name.trim() });
    onClose();
  };
  return (
    <Modal title="Bauteil" onClose={onClose}>
      <div className="form">
        <label><span>Name</span><input value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} /></label>
        <label><span>Kurzbezeichnung (max. 5 Zeichen)</span><input maxLength={5} value={p.short} onChange={(e) => setP({ ...p, short: e.target.value })} /></label>
        <label><span>Bauwerk</span>
          <select value={p.structureId} onChange={(e) => setP({ ...p, structureId: e.target.value })}>
            {structures.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
        <label><span>Kategorie</span>
          <select value={p.categoryId} onChange={(e) => setP({ ...p, categoryId: e.target.value })}>
            {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        <label className="wide"><span>Beschreibung</span><textarea rows={3} value={p.description} onChange={(e) => setP({ ...p, description: e.target.value })} /></label>
      </div>
      {err && <p className="error" role="alert">{err}</p>}
      <div className="row end">
        <button className="btn" onClick={onClose}>Abbrechen</button>
        <button className="btn primary" onClick={() => void save()}>Speichern</button>
      </div>
    </Modal>
  );
}
