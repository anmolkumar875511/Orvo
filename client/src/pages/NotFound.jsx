import { Link } from 'react-router-dom';
import { PageHeader } from '../components/layout/PageHeader.jsx';
import { Button } from '../components/ui';

export default function NotFound() {
  return (
    <>
      <PageHeader title="Page not found" description="This address does not match any page." />
      <Link to="/">
        <Button variant="secondary">Back to home</Button>
      </Link>
    </>
  );
}
