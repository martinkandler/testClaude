export type Theme = 'auto' | 'light' | 'dark';
const KEY = 'sbau-theme';

export function getTheme(): Theme {
  try {
    const v = localStorage.getItem(KEY);
    if (v === 'light' || v === 'dark' || v === 'auto') return v;
  } catch { /* Speicher gesperrt: Standard nutzen */ }
  return 'auto';
}

export function setTheme(t: Theme): void {
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem(KEY, t); } catch { /* ignorieren */ }
}
