import { useCallback, useEffect, useRef, useState } from 'react';
import type { PointerEvent as RPointerEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import * as pdfjs from 'pdfjs-dist';
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.js?url';
import { ChevronLeft, ChevronRight, Expand, Eye, EyeOff, ExternalLink, Hexagon, Maximize, MapPin, MousePointer2, Trash2, ZoomIn, ZoomOut } from 'lucide-react';
import { db, uid } from '../db';
import type { Marker, Project, Pt } from '../types';
import { Confirm } from './Modal';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

interface VS { page: number; tx: number; ty: number; s: number; pins: boolean; areas: boolean; mop: number; cat: string }
/** Pro Plan in der Sitzung gemerkter Ansichtszustand. */
const memory = new Map<string, VS>();
const MAX_PIXELS = 16_000_000;
type Tool = 'none' | 'pin' | 'poly';

interface Props { project: Project; planId: string; onOpenTarget: (t: 'structure' | 'part') => void }

export function PlanViewer({ project, planId, onOpenTarget }: Props) {
  const mem = memory.get(planId);
  const plan = useLiveQuery(() => db.plans.get(planId), [planId]);
  const rev = useLiveQuery(() => (plan ? db.planRevisions.get(plan.activeRevisionId) : undefined), [plan?.activeRevisionId]);
  const markers = useLiveQuery(() => db.markers.where('planId').equals(planId).toArray(), [planId]) ?? [];
  const structures = useLiveQuery(() => db.structures.where('projectId').equals(project.id).sortBy('name'), [project.id]) ?? [];
  const parts = useLiveQuery(() => db.parts.where('projectId').equals(project.id).sortBy('name'), [project.id]) ?? [];
  const cats = useLiveQuery(() => db.categories.where('scope').equals('part').toArray(), []) ?? [];

  const wrapRef = useRef<HTMLDivElement>(null);
  const vpRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pageRef = useRef<PDFPageProxy | null>(null);
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [img, setImg] = useState<{ url: string; w: number; h: number } | null>(null);
  const [numPages, setNumPages] = useState(1);
  const [page, setPage] = useState(mem?.page ?? 1);
  const [dim, setDim] = useState<{ w: number; h: number } | null>(null);
  const [view, setView] = useState({ tx: mem?.tx ?? 0, ty: mem?.ty ?? 0, s: mem?.s ?? 1 });
  const vref = useRef(view);
  vref.current = view;
  const [rs, setRs] = useState(view.s);
  const pending = useRef(mem ? { tx: mem.tx, ty: mem.ty, s: mem.s } : null);
  const [pins, setPins] = useState(mem?.pins ?? true);
  const [areas, setAreas] = useState(mem?.areas ?? true);
  const [mop, setMop] = useState(mem?.mop ?? 1);
  const [cat, setCat] = useState(mem?.cat ?? '');
  const [tool, setTool] = useState<Tool>('none');
  const [draft, setDraft] = useState<Pt[]>([]);
  const [tgt, setTgt] = useState('');
  const [color, setColor] = useState('#1d4ed8');
  const [sel, setSel] = useState<string | null>(null);
  const [edit, setEdit] = useState<{ id: string; points: Pt[] } | null>(null);
  const editRef = useRef(edit);
  editRef.current = edit;
  const dragV = useRef<number | null>(null);
  const [msg, setMsg] = useState('');
  const [confirmDel, setConfirmDel] = useState(false);

  useEffect(() => { memory.set(planId, { page, ...view, pins, areas, mop, cat }); });

  // Datei der aktiven Revision laden
  useEffect(() => {
    if (!rev) return;
    let dead = false;
    let d: PDFDocumentProxy | null = null;
    let url = '';
    void (async () => {
      if (rev.mime === 'application/pdf') {
        d = await pdfjs.getDocument({ data: new Uint8Array(await rev.blob.arrayBuffer()) }).promise;
        if (dead) { void d.destroy(); return; }
        setImg(null); setDoc(d); setNumPages(d.numPages);
        setPage((p) => Math.min(p, d!.numPages));
      } else {
        url = URL.createObjectURL(rev.blob);
        const im = new Image();
        im.src = url;
        await im.decode();
        if (dead) return;
        setDoc(null); setNumPages(1); setImg({ url, w: im.naturalWidth, h: im.naturalHeight });
      }
    })().catch(() => setMsg('Die Plandatei konnte nicht geladen werden.'));
    return () => { dead = true; if (d) void d.destroy(); if (url) URL.revokeObjectURL(url); };
  }, [rev?.id]);

  // Seite laden, Plangroesse bestimmen (Seitenwechsel verwirft verspaetete Ergebnisse)
  useEffect(() => {
    if (!doc) return;
    let dead = false;
    void doc.getPage(Math.min(page, doc.numPages)).then((p) => {
      if (dead) return;
      pageRef.current = p;
      const v = p.getViewport({ scale: 1 });
      setDim({ w: v.width, h: v.height });
    });
    return () => { dead = true; };
  }, [doc, page]);
  useEffect(() => { if (img) setDim({ w: img.w, h: img.h }); }, [img]);

  const fitScale = (d: { w: number; h: number }) => {
    const c = vpRef.current;
    return c ? Math.min(c.clientWidth / d.w, c.clientHeight / d.h) * 0.98 : 1;
  };
  const fit = useCallback((d: { w: number; h: number }) => {
    const c = vpRef.current;
    if (!c) return;
    const s = Math.min(c.clientWidth / d.w, c.clientHeight / d.h) * 0.98;
    setView({ s, tx: (c.clientWidth - d.w * s) / 2, ty: (c.clientHeight - d.h * s) / 2 });
    setRs(s);
  }, []);
  useEffect(() => {
    if (!dim) return;
    if (pending.current) { setView(pending.current); setRs(pending.current.s); pending.current = null; }
    else fit(dim);
  }, [dim, fit]);
  useEffect(() => { const t = setTimeout(() => setRs(view.s), 180); return () => clearTimeout(t); }, [view.s]);

  // Neu rendern in Zielaufloesung (Pixelzahl begrenzt, laufender Auftrag wird abgebrochen)
  useEffect(() => {
    const p = pageRef.current;
    const cv = canvasRef.current;
    if (!doc || !p || !cv || !dim) return;
    const k = Math.min(Math.max(rs * (window.devicePixelRatio || 1), 0.5), Math.sqrt(MAX_PIXELS / (dim.w * dim.h)));
    const vp = p.getViewport({ scale: k });
    const buf = document.createElement('canvas');
    buf.width = Math.floor(vp.width);
    buf.height = Math.floor(vp.height);
    const ctx = buf.getContext('2d');
    if (!ctx) return;
    const task = p.render({ canvasContext: ctx, viewport: vp });
    let dead = false;
    task.promise.then(() => {
      if (dead) return;
      cv.width = buf.width; cv.height = buf.height;
      cv.getContext('2d')?.drawImage(buf, 0, 0);
    }).catch(() => { /* abgebrochen */ });
    return () => { dead = true; task.cancel(); };
  }, [dim, rs, doc]);

  const zoomAt = useCallback((cx: number, cy: number, f: number) => {
    setView((v) => {
      const s = Math.min(Math.max(v.s * f, 0.05), 40);
      const k = s / v.s;
      return { s, tx: cx - (cx - v.tx) * k, ty: cy - (cy - v.ty) * k };
    });
  }, []);
  useEffect(() => {
    const el = vpRef.current;
    if (!el) return;
    const h = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * 0.0015));
    };
    el.addEventListener('wheel', h, { passive: false });
    return () => el.removeEventListener('wheel', h);
  }, [zoomAt]);

  // Zeiger: Pan (ein Zeiger), Pinch (zwei), Tipp und Doppeltipp
  const ptrs = useRef(new Map<number, Pt>());
  const g = useRef({ moved: 0, pinch: 0, multi: false, lastTap: 0, lx: 0, ly: 0 });
  const toPlan = (cx: number, cy: number): Pt => {
    const r = vpRef.current!.getBoundingClientRect();
    const v = vref.current;
    return { x: (cx - r.left - v.tx) / v.s, y: (cy - r.top - v.ty) / v.s };
  };
  const onDown = (e: RPointerEvent) => {
    vpRef.current?.setPointerCapture(e.pointerId);
    ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptrs.current.size === 1) { g.current.moved = 0; g.current.multi = false; }
    else {
      const [a, b] = [...ptrs.current.values()];
      g.current.multi = true; g.current.pinch = Math.hypot(a.x - b.x, a.y - b.y);
    }
  };
  const onMove = (e: RPointerEvent) => {
    const p = ptrs.current.get(e.pointerId);
    if (!p) return;
    const n = { x: e.clientX, y: e.clientY };
    ptrs.current.set(e.pointerId, n);
    if (ptrs.current.size === 1) {
      const dx = n.x - p.x, dy = n.y - p.y;
      g.current.moved += Math.abs(dx) + Math.abs(dy);
      if (g.current.moved > 6) setView((v) => ({ ...v, tx: v.tx + dx, ty: v.ty + dy }));
    } else if (ptrs.current.size === 2) {
      const [a, b] = [...ptrs.current.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const r = vpRef.current!.getBoundingClientRect();
      if (g.current.pinch > 0) zoomAt((a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top, d / g.current.pinch);
      g.current.pinch = d; g.current.moved += 10;
    }
  };
  const onUp = (e: RPointerEvent) => {
    if (!ptrs.current.delete(e.pointerId)) return;
    if (g.current.multi) { if (ptrs.current.size === 0) g.current.multi = false; return; }
    if (g.current.moved > 6 || !dim) return;
    const now = Date.now();
    const near = Math.hypot(e.clientX - g.current.lx, e.clientY - g.current.ly) < 30;
    const dbl = now - g.current.lastTap < 320 && near;
    g.current.lastTap = dbl ? 0 : now; g.current.lx = e.clientX; g.current.ly = e.clientY;
    if (tool === 'none') {
      if (dbl) {
        const r = vpRef.current!.getBoundingClientRect();
        if (vref.current.s > fitScale(dim) * 1.5) fit(dim); else zoomAt(e.clientX - r.left, e.clientY - r.top, 2.5);
      } else setSel(null);
      return;
    }
    const pt = toPlan(e.clientX, e.clientY);
    if (pt.x < 0 || pt.y < 0 || pt.x > dim.w || pt.y > dim.h) return;
    if (tool === 'pin') void addMarker('pin', [pt]); else setDraft((d) => [...d, pt]);
  };

  const addMarker = async (shape: Marker['shape'], points: Pt[]) => {
    if (!tgt) { setMsg('Bitte zuerst ein Bauwerk oder Bauteil wählen.'); return; }
    const [type, id] = tgt.split(':');
    await db.markers.add({
      id: uid(), projectId: project.id, planId, page, shape,
      targetType: type as Marker['targetType'], targetId: id, points, color, opacity: 0.35,
    });
    setMsg('');
  };
  const finishPoly = async () => { await addMarker('polygon', draft); setDraft([]); };
  const pick = (t: Tool) => { setTool(t); setDraft([]); setSel(null); setMsg(''); };

  const nameOf = (m: Marker) => (m.targetType === 'part' ? parts : structures).find((x) => x.id === m.targetId)?.name ?? '–';
  const catOf = (m: Marker) => parts.find((x) => x.id === m.targetId)?.categoryId;
  const visible = markers.filter((m) =>
    m.page === page && (m.shape === 'pin' ? pins : areas) &&
    (!cat || (m.targetType === 'part' && catOf(m) === cat)));
  const selected = markers.find((m) => m.id === sel);

  const openOriginal = () => {
    if (!rev) return;
    const u = URL.createObjectURL(rev.blob);
    window.open(rev.mime === 'application/pdf' ? `${u}#page=${page}` : u, '_blank');
  };
  const zoomCenter = (f: number) => { const c = vpRef.current; if (c) zoomAt(c.clientWidth / 2, c.clientHeight / 2, f); };
  const px = (n: number) => n / view.s;

  return (
    <div className="viewer" ref={wrapRef}>
      <div className="vtools">
        <strong>{plan?.title}</strong>
        {numPages > 1 && <>
          <button className="btn icon" aria-label="Vorherige Seite" title="Vorherige Seite" disabled={page <= 1} onClick={() => setPage(page - 1)}><ChevronLeft size={16} /></button>
          <span>Seite {page} / {numPages}</span>
          <button className="btn icon" aria-label="Nächste Seite" title="Nächste Seite" disabled={page >= numPages} onClick={() => setPage(page + 1)}><ChevronRight size={16} /></button>
        </>}
        <button className="btn icon" aria-label="Vergrößern" title="Vergrößern" onClick={() => zoomCenter(1.5)}><ZoomIn size={16} /></button>
        <button className="btn icon" aria-label="Verkleinern" title="Verkleinern" onClick={() => zoomCenter(1 / 1.5)}><ZoomOut size={16} /></button>
        <button className="btn icon" aria-label="Einpassen" title="Einpassen" onClick={() => dim && fit(dim)}><Maximize size={16} /></button>
        <button className="btn icon" aria-label="Vollbild" title="Vollbild" onClick={() => void wrapRef.current?.requestFullscreen?.()}><Expand size={16} /></button>
        <button className="btn icon" aria-label="Original-PDF öffnen" title="Original öffnen" onClick={openOriginal}><ExternalLink size={16} /></button>
      </div>
      <div className="vtools">
        <button className="btn icon" aria-label="Auswählen und verschieben" title="Auswählen" aria-pressed={tool === 'none'} onClick={() => pick('none')}><MousePointer2 size={16} /></button>
        <button className="btn icon" aria-label="Pin setzen" title="Pin setzen" aria-pressed={tool === 'pin'} onClick={() => pick('pin')}><MapPin size={16} /></button>
        <button className="btn icon" aria-label="Fläche zeichnen" title="Fläche zeichnen" aria-pressed={tool === 'poly'} onClick={() => pick('poly')}><Hexagon size={16} /></button>
        {tool !== 'none' && <>
          <select aria-label="Zuordnung" value={tgt} onChange={(e) => setTgt(e.target.value)}>
            <option value="">Bauwerk/Bauteil wählen</option>
            <optgroup label="Bauwerke">{structures.map((s) => <option key={s.id} value={`structure:${s.id}`}>{s.name}</option>)}</optgroup>
            <optgroup label="Bauteile">{parts.map((x) => <option key={x.id} value={`part:${x.id}`}>{x.name}</option>)}</optgroup>
          </select>
          <input type="color" aria-label="Farbe" value={color} onChange={(e) => setColor(e.target.value)} />
        </>}
        {tool === 'poly' && <>
          <button className="btn" disabled={draft.length < 3} onClick={() => void finishPoly()}>Fläche abschließen ({draft.length})</button>
          <button className="btn" disabled={!draft.length} onClick={() => setDraft(draft.slice(0, -1))}>Letzten Punkt entfernen</button>
        </>}
        <button className="btn" aria-pressed={pins} onClick={() => setPins(!pins)}>{pins ? <Eye size={16} /> : <EyeOff size={16} />} Pins</button>
        <button className="btn" aria-pressed={areas} onClick={() => setAreas(!areas)}>{areas ? <Eye size={16} /> : <EyeOff size={16} />} Flächen</button>
        <label className="check">Deckkraft <input type="range" min={0.1} max={1} step={0.05} value={mop} onChange={(e) => setMop(Number(e.target.value))} /></label>
        <select aria-label="Kategorie filtern" value={cat} onChange={(e) => setCat(e.target.value)}>
          <option value="">Alle Kategorien</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </div>
      {msg && <p className="error" role="alert">{msg}</p>}
      {selected && (
        <div className="selpanel row">
          <strong>{nameOf(selected)}</strong>
          <input type="color" aria-label="Markierungsfarbe" value={selected.color} onChange={(e) => void db.markers.update(selected.id, { color: e.target.value })} />
          {selected.shape === 'polygon' && <label className="check">Füllung
            <input type="range" min={0.05} max={0.9} step={0.05} value={selected.opacity} onChange={(e) => void db.markers.update(selected.id, { opacity: Number(e.target.value) })} /></label>}
          <button className="btn" onClick={() => onOpenTarget(selected.targetType)}>{selected.targetType === 'part' ? 'Bauteil öffnen' : 'Bauwerk öffnen'}</button>
          <button className="btn danger" onClick={() => setConfirmDel(true)}><Trash2 size={16} aria-hidden /> Markierung löschen</button>
        </div>
      )}

      <div className="vp" ref={vpRef} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
        {dim && (
          <div className="stage" style={{ width: dim.w, height: dim.h, transform: `translate(${view.tx}px,${view.ty}px) scale(${view.s})` }}>
            {img
              ? <img src={img.url} width={dim.w} height={dim.h} draggable={false} alt={plan?.title ?? 'Plan'} />
              : <canvas ref={canvasRef} style={{ width: dim.w, height: dim.h }} />}
            <svg width={dim.w} height={dim.h} style={{ position: 'absolute', left: 0, top: 0, pointerEvents: 'none' }}>
              {visible.map((m) => {
                const isSel = m.id === sel;
                const pts = edit && edit.id === m.id ? edit.points : m.points;
                const pick = (e: RPointerEvent) => { if (tool !== 'none') return; e.stopPropagation(); setSel(m.id); };
                return m.shape === 'polygon' ? (
                  <polygon key={m.id} points={pts.map((p) => `${p.x},${p.y}`).join(' ')} fill={m.color} fillOpacity={m.opacity * mop}
                    stroke={m.color} strokeWidth={px(isSel ? 3.5 : 2)} style={{ pointerEvents: tool === 'none' ? 'all' : 'none' }} onPointerDown={pick}>
                    <title>{nameOf(m)}</title></polygon>
                ) : (
                  <g key={m.id} transform={`translate(${pts[0].x},${pts[0].y})`} opacity={mop} style={{ pointerEvents: tool === 'none' ? 'all' : 'none' }} onPointerDown={pick}>
                    <circle r={px(isSel ? 14 : 11)} fill={m.color} stroke="#fff" strokeWidth={px(2)} />
                    <circle r={px(4)} fill="#fff" /><title>{nameOf(m)}</title>
                  </g>
                );
              })}
              {tool === 'poly' && draft.length > 0 && <>
                <polyline points={draft.map((p) => `${p.x},${p.y}`).join(' ')} fill="none" stroke={color} strokeWidth={px(2)} strokeDasharray={`${px(6)} ${px(4)}`} />
                {draft.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={px(5)} fill={color} />)}
              </>}
              {selected && selected.shape === 'polygon' && selected.page === page && (edit && edit.id === selected.id ? edit.points : selected.points).map((p, i) => (
                <circle key={i} cx={p.x} cy={p.y} r={px(10)} fill="#fff" stroke={selected.color} strokeWidth={px(3)} style={{ pointerEvents: 'all', cursor: 'move' }}
                  onPointerDown={(e) => { e.stopPropagation(); (e.target as Element).setPointerCapture(e.pointerId); dragV.current = i; setEdit({ id: selected.id, points: selected.points }); }}
                  onPointerMove={(e) => { const i2 = dragV.current; if (i2 === null) return; const pt = toPlan(e.clientX, e.clientY); setEdit((ed) => ed && { ...ed, points: ed.points.map((q, j) => (j === i2 ? pt : q)) }); }}
                  onPointerUp={() => { const ed = editRef.current; if (dragV.current !== null && ed) void db.markers.update(ed.id, { points: ed.points }); dragV.current = null; setEdit(null); }} />
              ))}
            </svg>
          </div>
        )}
      </div>
      {confirmDel && selected && (
        <Confirm title="Markierung löschen?" text={`Die Markierung für „${nameOf(selected)}“ wird entfernt. Der Plan und das Bauteil bleiben erhalten.`}
          confirmLabel="Löschen" onClose={() => setConfirmDel(false)}
          onConfirm={() => { void db.markers.delete(selected.id); setSel(null); setConfirmDel(false); }} />
      )}
    </div>
  );
}
