import { useMemo } from 'react';
import { CitationMarkdown } from './CitationMarkdown.jsx';
import { CiteContext } from './citeContext.js';
import { CiteButton } from './CiteButton.jsx';
import { ClaimSections } from './ClaimSections.jsx';
import { CriticRounds } from './CriticRounds.jsx';

export function FinalReport({ report, references }) {
  const sourceById = useMemo(
    () => new Map(report.sources.map((source) => [source.id, source])),
    [report.sources],
  );
  const { numberOf } = references;
  const claimTexts = useMemo(
    () =>
      new Map(
        Object.values(report.sections)
          .flat()
          .map((c) => [c.id, c.text]),
      ),
    [report.sections],
  );

  const renderCite = (id) => {
    const number = numberOf(id);
    return number ? <CiteButton number={number} title={sourceById.get(id)?.title ?? id} /> : null;
  };

  return (
    <article className="space-y-10">
      <header>
        <h2 className="text-2xl font-semibold tracking-tight">{report.title}</h2>
      </header>

      <section aria-label="Answer" className="max-w-prose text-[1.02rem]">
        <CiteContext.Provider value={renderCite}>
          <CitationMarkdown>{report.answer}</CitationMarkdown>
        </CiteContext.Provider>
      </section>

      {report.keyTakeaways.length > 0 && (
        <section aria-labelledby="takeaways">
          <h3 id="takeaways" className="mb-3 text-sm font-medium">
            Key takeaways
          </h3>
          <ul className="space-y-2">
            {report.keyTakeaways.map((point) => (
              <li key={point} className="flex gap-3 text-sm leading-relaxed">
                <span aria-hidden className="mt-2 size-1.5 shrink-0 rounded-full bg-accent" />
                {point}
              </li>
            ))}
          </ul>
        </section>
      )}

      <ClaimSections sections={report.sections} numberOf={numberOf} sourceById={sourceById} />

      <CriticRounds rounds={report.rounds ?? []} claimText={(id) => claimTexts.get(id) ?? id} />

      {report.limitations.length > 0 && (
        <section aria-labelledby="limits" className="rounded-xl bg-accent-soft/60 p-4">
          <h3 id="limits" className="mb-2 text-sm font-medium">
            Limits of this research
          </h3>
          <ul className="list-disc space-y-1 pl-5 text-sm text-muted">
            {report.limitations.map((limit) => (
              <li key={limit}>{limit}</li>
            ))}
          </ul>
        </section>
      )}
    </article>
  );
}
