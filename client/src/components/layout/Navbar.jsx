import { Link, NavLink, useLocation } from 'react-router-dom';
import { cn } from '../../utils/cn.js';
import { Logo } from './Logo.jsx';
import { ThemeToggle } from './ThemeToggle.jsx';

const links = [
  { to: '/', label: 'Research', matches: (path) => path === '/' || path.startsWith('/research') },
  { to: '/history', label: 'History' },
  { to: '/documents', label: 'Documents' },
  { to: '/memory', label: 'Memory' },
];

export function Navbar() {
  const { pathname } = useLocation();

  return (
    <header className="border-b border-line">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-2 px-4 sm:px-5">
        <Link to="/" aria-label="orvo home" className="shrink-0">
          <Logo />
        </Link>
        <nav className="no-scrollbar flex min-w-0 items-center gap-0.5 overflow-x-auto sm:gap-1">
          {links.map(({ to, label, matches }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                cn(
                  'shrink-0 rounded-lg px-2.5 py-1.5 text-sm font-medium transition-colors sm:px-3',
                  (matches ? matches(pathname) : isActive)
                    ? 'bg-accent-soft text-accent'
                    : 'text-muted hover:text-ink',
                )
              }
            >
              {label}
            </NavLink>
          ))}
          <ThemeToggle />
        </nav>
      </div>
    </header>
  );
}
