import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { APP_NAME } from '../shared/index';

const rootElement = document.getElementById('root');
if (rootElement) {
  createRoot(rootElement).render(
    <StrictMode>
      <main>
        <h1>{APP_NAME}</h1>
      </main>
    </StrictMode>
  );
}
