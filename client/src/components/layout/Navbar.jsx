import { Link, NavLink, useLocation } from 'react-router-dom';
import { cn } from '../../utils/cn.js';
import { Logo } from './Logo.jsx';
import { ThemeToggle } from './ThemeToggle.jsx';

const links = [
  { to: '/', label: 'Research', matches: (path) => path === '/' || path.startsWith('/research') },
  { to: '/history', label: 'History' },
  { to: '/documents', label: 'Documents' },
];

export function Navbar() {
  const { pathname } = useLocation();

  return (
    <header className="border-b border-line">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-5">
        <Link to="/" aria-label="orvo home">
          <Logo />
        </Link>
        <nav className="flex items-center gap-1">
          {links.map(({ to, label, matches }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                cn(
                  'rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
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
