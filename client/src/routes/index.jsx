import { createBrowserRouter, Navigate } from 'react-router-dom';
import { RouteError } from '../components/layout/RouteError.jsx';
import { Shell } from '../components/layout/Shell.jsx';
import Documents from '../pages/Documents.jsx';
import History from '../pages/History.jsx';
import Home from '../pages/Home.jsx';
import Memory from '../pages/Memory.jsx';
import NotFound from '../pages/NotFound.jsx';

export const router = createBrowserRouter([
  {
    element: <Shell />,
    errorElement: <RouteError />,
    children: [
      { path: '/', element: <Home /> },
      { path: '/research', element: <Navigate to="/" replace /> },
      {
        path: '/research/:id',
        lazy: async () => ({ Component: (await import('../pages/Research.jsx')).default }),
      },
      { path: '/history', element: <History /> },
      { path: '/documents', element: <Documents /> },
      { path: '/memory', element: <Memory /> },
      { path: '*', element: <NotFound /> },
    ],
  },
]);
