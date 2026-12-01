import { ServerStatus } from '../components/layout/ServerStatus.jsx';

export default function Home() {
  return (
    <section className="py-8">
      <h1 className="max-w-2xl text-5xl font-semibold leading-[1.05] tracking-tight sm:text-6xl">
        Answers, cross-examined.
      </h1>
      <p className="mt-6 max-w-lg text-lg leading-relaxed text-muted">
        Ask a hard question. Orvo splits it into tasks, sends specialist agents to research it,
        checks every claim, and returns one answer with its evidence.
      </p>
      <div className="mt-12">
        <ServerStatus />
      </div>
    </section>
  );
}
