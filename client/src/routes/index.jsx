import { createBrowserRouter } from 'react-router-dom';
import { Shell } from '../components/layout/Shell.jsx';
import Documents from '../pages/Documents.jsx';
import History from '../pages/History.jsx';
import Home from '../pages/Home.jsx';
import NotFound from '../pages/NotFound.jsx';
import Research from '../pages/Research.jsx';

export const router = createBrowserRouter([
  {
    element: <Shell />,
    children: [
      { path: '/', element: <Home /> },
      { path: '/research', element: <Research /> },
      { path: '/research/:id', element: <Research /> },
      { path: '/history', element: <History /> },
      { path: '/documents', element: <Documents /> },
      { path: '*', element: <NotFound /> },
    ],
  },
]);
