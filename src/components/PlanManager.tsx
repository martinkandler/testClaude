import { useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Eye, FilePlus, Pencil, Trash2 } from 'lucide-react';
import { addRevision, createPlan, db, deletePlan, uid } from '../db';
import type { Part, Plan, PlanLevel, Project, Structure } from '../types';
import { Confirm, Modal } from './Modal';

const LEVELS: PlanLevel[] = ['Übersicht', 'Bauwerk', 'Bauteil', 'Detail'];
const STATUS = ['Entwurf', 'Vorabzug', 'Freigegeben', 'Archiviert'];
const TYPES = ['Lageplan', 'Grundriss', 'Schnitt', 'Ansicht', 'Schalung', 'Bewehrung', 'Sonstiges'];

type Mode = 'all' | 'structure' | 'part';

export function PlanManager({ project, onOpen }: { project: Project; onOpen: (id: string) => void }) {
  const plans = useLiveQuery(() => db.plans.where('projectId').equals(project.id).toArray(), [project.id]) ?? [];
  const structures = useLiveQuery(() => db.structures.where('projectId').equals(project.id).sortBy('name'), [project.id]) ?? [];
  const parts = useLiveQuery(() => db.parts.where('projectId').equals(project.id).sortBy('name'), [project.id]) ?? [];
  const ids = plans.map((p) => p.id);
  const revs = useLiveQuery(() => db.planRevisions.where('planId').anyOf(ids).toArray(), [ids.join()]) ?? [];
  const [mode, setMode] = useState<Mode>('all');
  const [file, setFile] = useState<File | null>(null);
  const [edit, setEdit] = useState<Plan | null>(null);
  const [del, setDel] = useState<Plan | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const sorted = [...plans].sort((a, b) => a.number.localeCompare(b.number, 'de', { numeric: true }));
  const group = (title: string, items: Plan[], key: string) => ({ title, items, key });
  const groups =
    mode === 'all' ? [group('', sorted, 'all')]
    : mode === 'structure' ? [
        ...structures.map((s) => group(s.name, sorted.filter((p) => p.structureIds.includes(s.id)), s.id)),
        group('Ohne Bauwerk', sorted.filter((p) => !p.structureIds.length), 'none')]
    : [
        ...parts.map((x) => group(x.name, sorted.filter((p) => p.partIds.includes(x.id)), x.id)),
        group('Ohne Bauteil', sorted.filter((p) => !p.partIds.length), 'none')];

  const revLabel = (p: Plan) => revs.find((r) => r.id === p.activeRevisionId)?.label ?? '–';

  return (
    <section>
      <div className="row between">
        <h2>Planverwaltung</h2>
        <button className="btn primary" onClick={() => fileRef.current?.click()}><FilePlus size={16} aria-hidden /> Plan importieren</button>
        <input ref={fileRef} type="file" hidden accept="application/pdf,.pdf,image/png,image/jpeg,image/webp"
          onChange={(e) => { setFile(e.target.files?.[0] ?? null); e.target.value = ''; }} />
      </div>
      <div className="row" role="radiogroup" aria-label="Ansicht">
        {([['all', 'Alle Pläne'], ['structure', 'Nach Bauwerk'], ['part', 'Nach Bauteil']] as [Mode, string][]).map(([v, l]) => (
          <button key={v} role="radio" aria-checked={mode === v} className={`btn ${mode === v ? 'primary' : ''}`} onClick={() => setMode(v)}>{l}</button>
        ))}
      </div>
      {plans.length === 0 && <p className="empty">Noch kein Plan. Importiere ein PDF oder ein Planbild.</p>}
      {groups.filter((g) => g.items.length || mode === 'all').map((g) => (
        <div key={g.key} className="group">
          {g.title && <h3>{g.title}</h3>}
          <ul className="list">
            {g.items.map((p) => (
              <li key={p.id}>
                <div>
                  <strong>{p.number && `${p.number} · `}{p.title}</strong>
                  <small>Rev. {revLabel(p)} · {p.level} · {p.planType || 'ohne Typ'} · {p.status}</small>
                </div>
                <div className="row">
                  <button className="btn icon" aria-label="Im Planviewer öffnen" title="Im Planviewer öffnen" onClick={() => onOpen(p.id)}><Eye size={16} /></button>
                  <button className="btn icon" aria-label="Plan bearbeiten" title="Bearbeiten" onClick={() => setEdit(p)}><Pencil size={16} /></button>
                  <button className="btn icon" aria-label="Plan löschen" title="Löschen" onClick={() => setDel(p)}><Trash2 size={16} /></button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      ))}

      {file && <PlanForm project={project} structures={structures} parts={parts} file={file} onClose={() => setFile(null)} />}
      {edit && <PlanForm project={project} structures={structures} parts={parts} plan={edit} onClose={() => setEdit(null)} />}
      {del && (
        <Confirm title="Plan löschen?"
          text={`„${del.title}“ wird mit allen Revisionen und allen Markierungen auf diesem Plan gelöscht. Einen Plan mit neuer Datei ersetzt du besser über „Neue Revision“.`}
          confirmLabel="Löschen" onClose={() => setDel(null)}
          onConfirm={() => { void deletePlan(del.id); setDel(null); }} />
      )}
    </section>
  );
}

interface FormProps {
  project: Project; structures: Structure[]; parts: Part[]; file?: File; plan?: Plan; onClose: () => void;
}

function PlanForm({ project, structures, parts, file, plan, onClose }: FormProps) {
  const [p, setP] = useState<Omit<Plan, 'activeRevisionId' | 'kind'>>(plan ?? {
    id: uid(), projectId: project.id, title: (file?.name ?? '').replace(/\.[^.]+$/, ''), number: '',
    level: 'Bauwerk', planType: '', status: 'Entwurf', date: new Date().toISOString().slice(0, 10),
    categoryId: '', structureIds: [], partIds: [],
  });
  const [label, setLabel] = useState('A');
  const [err, setErr] = useState('');
  const cats = (useLiveQuery(() => db.categories.where('scope').equals('plan').toArray(), []) ?? [])
    .filter((c) => (!c.projectId || c.projectId === project.id) && !project.hiddenCategoryIds.includes(c.id));

  const toggle = (key: 'structureIds' | 'partIds', id: string) =>
    setP({ ...p, [key]: p[key].includes(id) ? p[key].filter((x) => x !== id) : [...p[key], id] });

  const save = async () => {
    if (!p.title.trim()) { setErr('Bitte eine Planbezeichnung eingeben.'); return; }
    if (plan) await db.plans.update(plan.id, { ...p, title: p.title.trim() });
    else if (file) await createPlan({ ...p, title: p.title.trim() }, file, label.trim() || 'A');
    onClose();
  };

  return (
    <Modal title={plan ? 'Plan bearbeiten' : 'Plan importieren'} onClose={onClose}>
      <div className="form">
        <label className="wide"><span>Planbezeichnung</span><input value={p.title} onChange={(e) => setP({ ...p, title: e.target.value })} /></label>
        <label><span>Plannummer</span><input value={p.number} onChange={(e) => setP({ ...p, number: e.target.value })} /></label>
        {!plan && <label><span>Revision</span><input value={label} onChange={(e) => setLabel(e.target.value)} /></label>}
        <label><span>Planebene</span>
          <select value={p.level} onChange={(e) => setP({ ...p, level: e.target.value as PlanLevel })}>{LEVELS.map((l) => <option key={l}>{l}</option>)}</select></label>
        <label><span>Plantyp</span><input list="plantypes" value={p.planType} onChange={(e) => setP({ ...p, planType: e.target.value })} />
          <datalist id="plantypes">{TYPES.map((t) => <option key={t} value={t} />)}</datalist></label>
        <label><span>Status</span>
          <select value={p.status} onChange={(e) => setP({ ...p, status: e.target.value })}>{STATUS.map((s) => <option key={s}>{s}</option>)}</select></label>
        <label><span>Datum</span><input type="date" value={p.date} onChange={(e) => setP({ ...p, date: e.target.value })} /></label>
        <label><span>Ablagekategorie</span>
          <select value={p.categoryId} onChange={(e) => setP({ ...p, categoryId: e.target.value })}>
            <option value="">Keine</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        <div className="wide"><span>Bauwerke</span>
          <div className="scroll">{structures.length === 0 && <small>Noch keine Bauwerke.</small>}
            {structures.map((s) => <label key={s.id}><input type="checkbox" checked={p.structureIds.includes(s.id)} onChange={() => toggle('structureIds', s.id)} />{s.name}</label>)}</div></div>
        <div className="wide"><span>Bauteile</span>
          <div className="scroll">{parts.length === 0 && <small>Noch keine Bauteile.</small>}
            {parts.map((x) => <label key={x.id}><input type="checkbox" checked={p.partIds.includes(x.id)} onChange={() => toggle('partIds', x.id)} />{x.name}</label>)}</div></div>
      </div>
      {plan && <Revisions plan={plan} />}
      {err && <p className="error" role="alert">{err}</p>}
      <div className="row end">
        <button className="btn" onClick={onClose}>Abbrechen</button>
        <button className="btn primary" onClick={() => void save()}>Speichern</button>
      </div>
    </Modal>
  );
}

function Revisions({ plan }: { plan: Plan }) {
  const revs = useLiveQuery(() => db.planRevisions.where('planId').equals(plan.id).toArray(), [plan.id]) ?? [];
  const active = useLiveQuery(() => db.plans.get(plan.id).then((x) => x?.activeRevisionId), [plan.id]);
  const [label, setLabel] = useState('');
  const ref = useRef<HTMLInputElement>(null);
  const sorted = [...revs].sort((a, b) => b.createdAt - a.createdAt);

  return (
    <div>
      <h3>Revisionen</h3>
      <ul className="list">
        {sorted.map((r) => (
          <li key={r.id}>
            <span>Rev. {r.label} <small>{r.name} · {r.date}</small></span>
            {r.id === active ? <strong>aktiv</strong>
              : <button className="btn" onClick={() => void db.plans.update(plan.id, { activeRevisionId: r.id, kind: r.mime === 'application/pdf' ? 'pdf' : 'image' })}>Aktivieren</button>}
          </li>
        ))}
      </ul>
      <div className="row">
        <input placeholder="Neue Revision, z. B. B" value={label} onChange={(e) => setLabel(e.target.value)} />
        <button className="btn" disabled={!label.trim()} onClick={() => ref.current?.click()}>Datei wählen und hinzufügen</button>
        <input ref={ref} type="file" hidden accept="application/pdf,.pdf,image/png,image/jpeg,image/webp"
          onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) { void addRevision(plan, f, label.trim(), new Date().toISOString().slice(0, 10)); setLabel(''); } }} />
      </div>
    </div>
  );
}
