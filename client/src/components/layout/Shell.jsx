import { Outlet } from 'react-router-dom';
import { Navbar } from './Navbar.jsx';

export function Shell() {
  return (
    <div className="min-h-dvh">
      <Navbar />
      <main className="mx-auto w-full max-w-6xl px-5 py-12">
        <Outlet />
      </main>
    </div>
  );
}
