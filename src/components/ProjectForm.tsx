import { useState } from 'react';
import { db } from '../db';
import type { Project } from '../types';
import { Modal } from './Modal';

type TextKey = 'name' | 'costCenter' | 'contractNo' | 'client' | 'contractor' | 'place' | 'start' | 'end' | 'contact' | 'description' | 'notes';

const FIELDS: [TextKey, string, 'text' | 'date' | 'area'][] = [
  ['name', 'Bezeichnung', 'text'], ['costCenter', 'Kostenstelle', 'text'],
  ['contractNo', 'Vertragsnummer', 'text'], ['client', 'Bauherr', 'text'],
  ['contractor', 'Auftragnehmer', 'text'], ['place', 'Ort', 'text'],
  ['start', 'Beginn', 'date'], ['end', 'Ende', 'date'],
  ['contact', 'Ansprechpartner', 'text'], ['description', 'Beschreibung', 'area'],
  ['notes', 'Bemerkungen', 'area'],
];

interface Props { initial: Project; isNew: boolean; onDone: (id?: string) => void }

export function ProjectForm({ initial, isNew, onDone }: Props) {
  const [p, setP] = useState<Project>(initial);
  const [err, setErr] = useState('');

  const save = async () => {
    if (!p.name.trim()) { setErr('Bitte eine Bezeichnung eingeben.'); return; }
    await db.projects.put({ ...p, name: p.name.trim(), updatedAt: Date.now() });
    onDone(p.id);
  };

  return (
    <Modal title={isNew ? 'Neues Bauvorhaben' : 'Projekt bearbeiten'} onClose={() => onDone()}>
      <div className="form">
        {FIELDS.map(([key, label, kind]) => (
          <label key={key} className={kind === 'area' ? 'wide' : ''}>
            <span>{label}</span>
            {kind === 'area' ? (
              <textarea rows={3} value={p[key]} onChange={(e) => setP({ ...p, [key]: e.target.value })} />
            ) : (
              <input type={kind} value={p[key]} onChange={(e) => setP({ ...p, [key]: e.target.value })} />
            )}
          </label>
        ))}
      </div>
      {err && <p className="error" role="alert">{err}</p>}
      <div className="row end">
        <button className="btn" onClick={() => onDone()}>Abbrechen</button>
        <button className="btn primary" onClick={() => void save()}>Speichern</button>
      </div>
    </Modal>
  );
}
