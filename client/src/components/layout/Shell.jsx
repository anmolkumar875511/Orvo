import { Outlet } from 'react-router-dom';
import { Navbar } from './Navbar.jsx';

export function Shell() {
  return (
    <div className="min-h-dvh">
      <Navbar />
      <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-5 sm:py-10">
        <Outlet />
      </main>
    </div>
  );
}
