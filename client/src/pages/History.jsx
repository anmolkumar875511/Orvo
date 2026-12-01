import { PageHeader } from '../components/layout/PageHeader.jsx';
import { Card } from '../components/ui';

export default function History() {
  return (
    <>
      <PageHeader title="History" description="Past research runs will be listed here." />
      <Card className="max-w-md text-sm text-muted">Nothing here yet.</Card>
    </>
  );
}
