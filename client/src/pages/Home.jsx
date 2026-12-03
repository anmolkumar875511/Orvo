import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ServerStatus } from '../components/layout/ServerStatus.jsx';
import { ExampleQueries } from '../components/query/ExampleQueries.jsx';
import { QueryBox } from '../components/query/QueryBox.jsx';
import { useDocuments } from '../hooks/useDocuments.js';
import { useStartResearch } from '../hooks/useStartResearch.js';

export default function Home() {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const start = useStartResearch();
  const documents = useDocuments();
  const documentCount = documents.data?.length ?? 0;

  const submit = (text) =>
    start.mutate({ query: text }, { onSuccess: ({ id }) => navigate(`/research/${id}`) });

  return (
    <section className="mx-auto max-w-3xl py-8">
      <h1 className="text-5xl font-semibold leading-[1.05] tracking-tight sm:text-6xl">
        Answers, cross-examined.
      </h1>
      <p className="mt-6 max-w-lg text-lg leading-relaxed text-muted">
        Ask a hard question. Orvo splits it into tasks, sends specialist agents to research it,
        checks every claim, and returns one answer with its evidence.
      </p>

      <div className="mt-10 space-y-3">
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
        <ExampleQueries onPick={setQuery} />
      </div>

      <div className="mt-14">
        <ServerStatus />
      </div>
    </section>
  );
}
