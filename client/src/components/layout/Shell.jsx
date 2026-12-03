import { Outlet } from 'react-router-dom';
import { Navbar } from './Navbar.jsx';

export function Shell() {
  return (
    <div className="min-h-dvh">
      <Navbar />
      <main className="mx-auto w-full max-w-7xl px-5 py-10">
        <Outlet />
      </main>
    </div>
  );
}
