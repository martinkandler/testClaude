import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, uid } from '../db';
import type { CategoryScope, Project } from '../types';
import { getTheme, setTheme, type Theme } from '../theme';

const SCOPES: [CategoryScope, string][] = [['part', 'Bauteile'], ['plan', 'Planablage'], ['qs', 'QS-Ablage']];
const THEMES: [Theme, string][] = [['auto', 'Automatisch'], ['light', 'Hell'], ['dark', 'Dunkel']];

export function Settings({ project }: { project: Project }) {
  const [theme, setT] = useState<Theme>(getTheme());
  const [scope, setScope] = useState<CategoryScope>('part');
  const [name, setName] = useState('');
  const all = useLiveQuery(() => db.categories.where('scope').equals(scope).toArray(), [scope]);
  const cats = (all ?? []).filter((c) => !c.projectId || c.projectId === project.id);

  const toggle = (id: string) => {
    const hidden = project.hiddenCategoryIds.includes(id)
      ? project.hiddenCategoryIds.filter((x) => x !== id)
      : [...project.hiddenCategoryIds, id];
    void db.projects.update(project.id, { hiddenCategoryIds: hidden, updatedAt: Date.now() });
  };
  const add = async () => {
    if (!name.trim()) return;
    await db.categories.add({ id: uid(), scope, name: name.trim(), projectId: project.id });
    setName('');
  };

  return (
    <section>
      <h2>Projekteinstellungen</h2>
      <h3>Darstellung</h3>
      <div className="row" role="radiogroup" aria-label="Design">
        {THEMES.map(([v, l]) => (
          <button key={v} role="radio" aria-checked={theme === v} className={`btn ${theme === v ? 'primary' : ''}`}
            onClick={() => { setTheme(v); setT(v); }}>{l}</button>
        ))}
      </div>

      <h3>Kategorien</h3>
      <div className="row">
        {SCOPES.map(([v, l]) => (
          <button key={v} className={`btn ${scope === v ? 'primary' : ''}`} onClick={() => setScope(v)}>{l}</button>
        ))}
      </div>
      <ul className="list">
        {cats.map((c) => (
          <li key={c.id}>
            <span>{c.name} <small>{c.projectId ? 'Projekt' : 'Standard'}</small></span>
            <label className="check">
              <input type="checkbox" checked={!project.hiddenCategoryIds.includes(c.id)} onChange={() => toggle(c.id)} />
              <span>im Projekt sichtbar</span>
            </label>
          </li>
        ))}
      </ul>
      <div className="row">
        <input placeholder="Neue projektspezifische Kategorie" value={name} onChange={(e) => setName(e.target.value)} />
        <button className="btn" onClick={() => void add()}>Hinzufügen</button>
      </div>
    </section>
  );
}
