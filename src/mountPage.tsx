import { StrictMode, type ReactElement } from 'react';
import { createRoot } from 'react-dom/client';
import { ErrorBoundary } from './components/ErrorBoundary';

import { tidyAddressBar } from './page-routes';

export function mountPage(page: ReactElement, { strict = true } = {}) {
  tidyAddressBar();
  const content = <ErrorBoundary>{page}</ErrorBoundary>;
  createRoot(document.getElementById('root')!).render(strict ? <StrictMode>{content}</StrictMode> : content);
}
