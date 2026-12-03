import { jumpTo } from '../../utils/dom.js';

export function CiteButton({ number, title }) {
  return (
    <button
      type="button"
      onClick={() => jumpTo(`ref-${number}`)}
      aria-label={`Source ${number}: ${title}`}
      title={title}
      className="mx-px align-super text-[0.68em] font-medium text-accent hover:underline"
    >
      [{number}]
    </button>
  );
}
