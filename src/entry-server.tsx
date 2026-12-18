import { StrictMode } from 'react';
import { renderToString } from 'react-dom/server';
import App from './App';

/** The first-visit screen (no saved data, overview route), rendered at build time into index.html. */
export function render() {
  return renderToString(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
