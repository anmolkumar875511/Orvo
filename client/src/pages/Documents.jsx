import { useRef, useState } from 'react';
import { PageHeader } from '../components/layout/PageHeader.jsx';
import { Button, Card, Notice, Skeleton } from '../components/ui';
import { useDeleteDocument, useDocuments, useUploadDocument } from '../hooks/useDocuments.js';
import { formatBytes, timeAgo } from '../utils/format.js';

function DocumentRow({ doc, onDelete, deleting }) {
  const [confirming, setConfirming] = useState(false);

  return (
    <li className="flex items-center justify-between gap-4 py-3">
      <div className="min-w-0">
        <p className="truncate text-sm font-medium">{doc.name}</p>
        <p className="text-xs text-muted">
          {formatBytes(doc.size)} · {doc.chunkCount} passages · {timeAgo(doc.uploadedAt)}
        </p>
      </div>
      {confirming ? (
        <div className="flex shrink-0 gap-2">
          <Button variant="ghost" size="sm" onClick={() => setConfirming(false)}>
            Keep
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => onDelete(doc.id)}
            disabled={deleting}
          >
            Delete
          </Button>
        </div>
      ) : (
        <Button variant="ghost" size="sm" onClick={() => setConfirming(true)}>
          Remove
        </Button>
      )}
    </li>
  );
}

export default function Documents() {
  const inputRef = useRef(null);
  const { data, isPending, error } = useDocuments();
  const upload = useUploadDocument();
  const remove = useDeleteDocument();

  const onPick = (event) => {
    const file = event.target.files?.[0];
    if (file) upload.mutate(file);
    event.target.value = '';
  };

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Documents"
        description="Upload a PDF, text or Markdown file. Agents can search it and use it as a source."
      />

      <div className="mb-6 flex items-center gap-4">
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,.txt,.md"
          onChange={onPick}
          className="sr-only"
          aria-label="Choose a document to upload"
        />
        <Button onClick={() => inputRef.current?.click()} disabled={upload.isPending}>
          {upload.isPending ? 'Reading and indexing…' : 'Upload a file'}
        </Button>
        <span className="text-xs text-muted">.pdf, .txt or .md · up to 10 MB</span>
      </div>

      {upload.error && (
        <Notice tone="bad" className="mb-6">
          {upload.error.message}
        </Notice>
      )}
      {remove.error && (
        <Notice tone="bad" className="mb-6">
          {remove.error.message}
        </Notice>
      )}

      {isPending && <Skeleton className="h-24 rounded-xl" />}
      {error && <Notice tone="bad">{error.message}</Notice>}
      {data?.length === 0 && (
        <Card className="py-10 text-center text-sm text-muted">No documents yet.</Card>
      )}
      {data?.length > 0 && (
        <Card className="px-4 py-1">
          <ul className="divide-y divide-line">
            {data.map((doc) => (
              <DocumentRow
                key={doc.id}
                doc={doc}
                onDelete={(id) => remove.mutate(id)}
                deleting={remove.isPending}
              />
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
