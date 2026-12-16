import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { LayoutProvider } from './lib/layout.jsx';
import { App } from './App.jsx';
import './styles.css';
import './styles-v2.css';
import './styles-v3.css';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <LayoutProvider>
        <App />
      </LayoutProvider>
    </BrowserRouter>
  </StrictMode>
);
