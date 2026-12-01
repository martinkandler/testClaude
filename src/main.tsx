import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { seedDefaults } from './db';
import { getTheme, setTheme } from './theme';
import './styles.css';

setTheme(getTheme());
void seedDefaults().then(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode><App /></StrictMode>,
  );
});
