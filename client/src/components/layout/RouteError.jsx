import { Link, useRouteError } from 'react-router-dom';
import { describeRouteError } from '../../utils/routeError.js';
import { Button } from '../ui';
import { Logo } from './Logo.jsx';

export function RouteError() {
  const error = useRouteError();

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-5 px-5 text-center">
      <Logo />
      <div className="space-y-2">
        <h1 className="text-xl font-semibold tracking-tight">We hit a snag</h1>
        <p className="text-sm text-muted">{describeRouteError(error)}</p>
      </div>
      <div className="flex gap-2">
        <Button onClick={() => window.location.reload()}>Reload</Button>
        <Link to="/">
          <Button variant="secondary">Home</Button>
        </Link>
      </div>
    </div>
  );
}
