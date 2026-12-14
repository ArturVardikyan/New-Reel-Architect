import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { configure } from 'mobx';
import { App } from './App';
import './styles.css';
import './panel.css';

// Every store mutation must happen inside an action; violations fail loudly in development.
configure({ enforceActions: 'always' });

const container = document.getElementById('root');
if (!container) throw new Error('Root element #root is missing');

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
