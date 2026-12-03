import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { FinalReport } from '../src/components/report/FinalReport.jsx';
import { SourcesPanel } from '../src/components/report/SourcesPanel.jsx';
import { buildReferences } from '../src/utils/references.js';
import { sample, sampleReport } from './helpers/kit.jsx';

const renderReport = (report = sampleReport()) => {
  const references = buildReferences({ answer: report.answer, sources: report.sources });
  render(
    <>
      <FinalReport report={report} references={references} />
      <SourcesPanel references={references} isActive={false} />
    </>,
  );
  return { report, references };
};

describe('FinalReport', () => {
  it('shows the title, key takeaways and limits', () => {
    renderReport();
    expect(screen.getByRole('heading', { level: 2, name: 'Sleep and memory' })).toBeInTheDocument();
    expect(screen.getByText('Sleep matters.')).toBeInTheDocument();
    expect(screen.getByText('Small studies.')).toBeInTheDocument();
  });

  it('turns source labels into numbers in the order they are first cited', () => {
    renderReport();
    const answer = screen.getByLabelText('Answer');
    // s3 is cited first, so it is [1]; s1 is [2]; s2 is [3].
    expect(within(answer).getByRole('button', { name: 'Source 1: Source 3' })).toHaveTextContent(
      '[1]',
    );
    expect(within(answer).getByRole('button', { name: 'Source 2: Source 1' })).toHaveTextContent(
      '[2]',
    );
    expect(within(answer).getByRole('button', { name: 'Source 3: Source 2' })).toHaveTextContent(
      '[3]',
    );
  });

  it('drops citations to sources that do not exist and never shows raw labels', () => {
    renderReport();
    const answer = screen.getByLabelText('Answer');
    expect(answer).not.toHaveTextContent('[s');
    expect(within(answer).getAllByRole('button')).toHaveLength(3);
    expect(answer).toHaveTextContent('A point');
  });

  it('renders markdown, including inside lists', () => {
    const report = sampleReport();
    report.answer = '**Short answer:** yes [s1].\n\n- First point [s2]\n- Second point';
    renderReport(report);
    const answer = screen.getByLabelText('Answer');
    expect(within(answer).getByText('Short answer:').tagName).toBe('STRONG');
    expect(within(answer).getAllByRole('listitem')).toHaveLength(2);
    expect(within(answer).getByRole('button', { name: /Source 2: Source 2/ })).toBeInTheDocument();
  });

  it('does not run HTML that the model wrote', () => {
    const report = sampleReport();
    report.answer = 'Hello <img src=x onerror="alert(1)"> world <script>bad()</script>';
    const { container } = render(
      <FinalReport report={report} references={buildReferences({ sources: [] })} />,
    );
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('script')).toBeNull();
  });

  it('groups claims by label and shows confidence', () => {
    renderReport();
    const verified = screen.getByRole('region', { name: /Verified/ });
    expect(within(verified).getByText('Sleep consolidates memory.')).toBeInTheDocument();
    expect(within(verified).getByText('70%')).toBeInTheDocument();

    expect(screen.getByRole('region', { name: /Sources disagree/ })).toHaveTextContent('50%');
    expect(screen.getByRole('region', { name: /Uncertain/ })).toHaveTextContent(
      'It works for naps too.',
    );
  });

  it('shows supporting and disagreeing sources on a disputed claim', () => {
    renderReport();
    const disputed = screen.getByRole('region', { name: /Sources disagree/ });
    expect(within(disputed).getByText('Sources')).toBeInTheDocument();
    expect(within(disputed).getByText('Disagree')).toBeInTheDocument();
    expect(within(disputed).getByRole('button', { name: /site2\.com/ })).toBeInTheDocument();
    expect(within(disputed).getByRole('button', { name: /site4\.com/ })).toBeInTheDocument();
  });

  it('hides empty groups and empty takeaway or limit sections', () => {
    const report = sampleReport();
    report.sections = { verified: [], conflicting: [], uncertain: report.sections.uncertain };
    report.keyTakeaways = [];
    report.limitations = [];
    renderReport(report);
    expect(screen.queryByRole('region', { name: /Verified/ })).toBeNull();
    expect(screen.queryByText('Key takeaways')).toBeNull();
    expect(screen.queryByText('Limits of this research')).toBeNull();
  });

  it('jumps to the matching source when a citation is clicked', async () => {
    const user = userEvent.setup();
    renderReport();
    const answer = screen.getByLabelText('Answer');

    await user.click(within(answer).getByRole('button', { name: 'Source 1: Source 3' }));

    const target = document.getElementById('ref-1');
    expect(target).toHaveTextContent('Source 3');
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled();
    expect(target.classList.contains('flash')).toBe(true);
  });
});

describe('SourcesPanel', () => {
  it('lists numbered sources with domain, date and a safe external link', () => {
    renderReport();
    const first = document.getElementById('ref-1');
    const link = within(first).getByRole('link', { name: 'Source 3' });
    expect(link).toHaveAttribute('href', 'https://site3.com/a');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link.getAttribute('rel')).toContain('noopener');
    expect(first).toHaveTextContent('site3.com');
    expect(first).toHaveTextContent('2025');
  });

  it('does not link uploaded documents and shows a score when there is one', () => {
    const sources = [
      sample.source(1, {
        url: 'document://abc#0',
        domain: 'uploaded document',
        title: 'paper.pdf',
        score: 0.82,
      }),
    ];
    render(<SourcesPanel references={buildReferences({ sources })} isActive={false} />);
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.getByText('paper.pdf')).toBeInTheDocument();
    expect(screen.getByText('score 0.82')).toBeInTheDocument();
  });

  it('explains an empty panel while running and after', () => {
    const { rerender } = render(<SourcesPanel references={buildReferences({})} isActive />);
    expect(screen.getByText('Sources appear as the run finishes.')).toBeInTheDocument();
    rerender(<SourcesPanel references={buildReferences({})} isActive={false} />);
    expect(screen.getByText('No sources were found.')).toBeInTheDocument();
  });

  it('is quiet about jumps to missing targets', async () => {
    const { jumpTo } = await import('../src/utils/dom.js');
    expect(() => jumpTo('ref-99')).not.toThrow();
    expect(vi.isMockFunction(Element.prototype.scrollIntoView)).toBe(true);
  });
});
