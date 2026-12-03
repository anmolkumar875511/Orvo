import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ServerStatus } from '../components/layout/ServerStatus.jsx';
import { ExampleQueries } from '../components/query/ExampleQueries.jsx';
import { Notice } from '../components/ui';
import { QueryBox } from '../components/query/QueryBox.jsx';
import { useDocuments } from '../hooks/useDocuments.js';
import { useHealth } from '../hooks/useHealth.js';
import { useStartResearch } from '../hooks/useStartResearch.js';
import { toast } from '../store/toastStore.js';
import { findExample } from '../utils/query.js';

export default function Home() {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const start = useStartResearch();
  const documents = useDocuments();
  const health = useHealth();
  const documentCount = documents.data?.length ?? 0;

  const pick = (text) => {
    setQuery(text);
    if (findExample(text)?.needsDocument && documentCount === 0) {
      toast.info('This example reads a document. Upload one on the Documents page first.');
    }
  };

  const submit = (text) =>
    start.mutate({ query: text }, { onSuccess: ({ id }) => navigate(`/research/${id}`) });

  return (
    <section className="mx-auto max-w-3xl py-2 sm:py-8">
      <h1 className="text-4xl font-semibold leading-[1.08] tracking-tight sm:text-5xl md:text-6xl">
        Answers, cross-examined.
      </h1>
      <p className="mt-5 max-w-lg text-base leading-relaxed text-muted sm:mt-6 sm:text-lg">
        Ask a hard question. Orvo splits it into tasks, sends specialist agents to research it,
        checks every claim, and returns one answer with its evidence.
      </p>

      {health.data?.readOnly && (
        <Notice className="mt-8">
          This is a read-only demo. Open a saved run from{' '}
          <Link to="/history" className="text-accent hover:underline">
            History
          </Link>{' '}
          to see how Orvo works.
        </Notice>
      )}

      <div className="mt-8 space-y-3 sm:mt-10">
        <QueryBox
          value={query}
          onChange={setQuery}
          onSubmit={submit}
          pending={start.isPending}
          error={start.error?.message ?? null}
        />
        {documentCount > 0 && (
          <p className="text-xs text-muted">
            {documentCount} uploaded document{documentCount === 1 ? '' : 's'} will be searched.{' '}
            <Link to="/documents" className="text-accent hover:underline">
              Manage
            </Link>
          </p>
        )}
      </div>

      <div className="mt-10">
        <ExampleQueries onPick={pick} />
      </div>

      <div className="mt-12 sm:mt-14">
        <ServerStatus />
      </div>
    </section>
  );
}
