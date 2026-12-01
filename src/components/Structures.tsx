import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Plus, Pencil, Trash2 } from 'lucide-react';
import { db, deleteStructure, uid } from '../db';
import type { Structure } from '../types';
import { Confirm, Modal } from './Modal';

export function Structures({ projectId }: { projectId: string }) {
  const items = useLiveQuery(() => db.structures.where('projectId').equals(projectId).sortBy('name'), [projectId]);
  const parts = useLiveQuery(() => db.parts.where('projectId').equals(projectId).toArray(), [projectId]);
  const [edit, setEdit] = useState<Structure | null>(null);
  const [del, setDel] = useState<Structure | null>(null);

  const count = (id: string) => (parts ?? []).filter((x) => x.structureId === id).length;

  return (
    <section>
      <div className="row between">
        <h2>Bauwerke</h2>
        <button className="btn primary" onClick={() => setEdit({ id: uid(), projectId, name: '', short: '', description: '' })}>
          <Plus size={16} aria-hidden /> Bauwerk anlegen
        </button>
      </div>
      {items?.length === 0 && <p className="empty">Noch kein Bauwerk. Lege eines an, um Bauteile zuzuordnen.</p>}
      <ul className="list">
        {items?.map((s) => (
          <li key={s.id}>
            <div>
              <strong>{s.name}</strong> {s.short && <code>{s.short}</code>}
              <small>{count(s.id)} Bauteile</small>
              {s.description && <p>{s.description}</p>}
            </div>
            <div className="row">
              <button className="btn icon" aria-label="Bauwerk bearbeiten" title="Bearbeiten" onClick={() => setEdit(s)}><Pencil size={16} /></button>
              <button className="btn icon" aria-label="Bauwerk löschen" title="Löschen" onClick={() => setDel(s)}><Trash2 size={16} /></button>
            </div>
          </li>
        ))}
      </ul>

      {edit && <StructureForm value={edit} onClose={() => setEdit(null)} />}
      {del && (
        <Confirm
          title="Bauwerk löschen?"
          text={`„${del.name}“ und die ${count(del.id)} zugehörigen Bauteile werden endgültig gelöscht. Spätere Zuordnungen von Plänen, Fotos und Nachweisen zu diesen Bauteilen entfallen ebenfalls.`}
          confirmLabel="Löschen"
          onClose={() => setDel(null)}
          onConfirm={() => { void deleteStructure(del.id); setDel(null); }}
        />
      )}
    </section>
  );
}

function StructureForm({ value, onClose }: { value: Structure; onClose: () => void }) {
  const [s, setS] = useState(value);
  const [err, setErr] = useState('');
  const save = async () => {
    if (!s.name.trim()) { setErr('Bitte einen Namen eingeben.'); return; }
    await db.structures.put({ ...s, name: s.name.trim() });
    onClose();
  };
  return (
    <Modal title="Bauwerk" onClose={onClose}>
      <div className="form">
        <label><span>Name</span><input value={s.name} onChange={(e) => setS({ ...s, name: e.target.value })} /></label>
        <label><span>Kurzbezeichnung (max. 5 Zeichen)</span><input maxLength={5} value={s.short} onChange={(e) => setS({ ...s, short: e.target.value })} /></label>
        <label className="wide"><span>Beschreibung</span><textarea rows={3} value={s.description} onChange={(e) => setS({ ...s, description: e.target.value })} /></label>
      </div>
      {err && <p className="error" role="alert">{err}</p>}
      <div className="row end">
        <button className="btn" onClick={onClose}>Abbrechen</button>
        <button className="btn primary" onClick={() => void save()}>Speichern</button>
      </div>
    </Modal>
  );
}
