import { createBrowserRouter, Navigate } from 'react-router-dom';
import { Shell } from '../components/layout/Shell.jsx';
import Documents from '../pages/Documents.jsx';
import History from '../pages/History.jsx';
import Home from '../pages/Home.jsx';
import NotFound from '../pages/NotFound.jsx';

export const router = createBrowserRouter([
  {
    element: <Shell />,
    children: [
      { path: '/', element: <Home /> },
      { path: '/research', element: <Navigate to="/" replace /> },
      {
        path: '/research/:id',
        lazy: async () => ({ Component: (await import('../pages/Research.jsx')).default }),
      },
      { path: '/history', element: <History /> },
      { path: '/documents', element: <Documents /> },
      { path: '*', element: <NotFound /> },
    ],
  },
]);
