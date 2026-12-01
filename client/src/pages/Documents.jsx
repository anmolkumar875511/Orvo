import { PageHeader } from '../components/layout/PageHeader.jsx';
import { Card } from '../components/ui';

export default function Documents() {
  return (
    <>
      <PageHeader
        title="Documents"
        description="Uploaded PDFs and text files for document retrieval will appear here."
      />
      <Card className="max-w-md text-sm text-muted">Nothing here yet.</Card>
    </>
  );
}
