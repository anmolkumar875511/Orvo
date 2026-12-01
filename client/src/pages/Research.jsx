import { PageHeader } from '../components/layout/PageHeader.jsx';
import { Card } from '../components/ui';

export default function Research() {
  return (
    <>
      <PageHeader
        title="Research"
        description="The research workspace opens here once agents and the live stream are connected."
      />
      <Card className="max-w-md text-sm text-muted">Nothing here yet.</Card>
    </>
  );
}
