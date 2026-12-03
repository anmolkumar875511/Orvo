import { Children, Fragment, useContext } from 'react';
import Markdown from 'react-markdown';
import { splitCitations } from '../../utils/citations.js';
import { CiteContext } from './citeContext.js';

function Cited({ children }) {
  const renderCite = useContext(CiteContext);
  return Children.map(children, (child) =>
    typeof child === 'string'
      ? splitCitations(child).map((part, i) => (
          <Fragment key={i}>{typeof part === 'string' ? part : renderCite(part.ids[0])}</Fragment>
        ))
      : child,
  );
}

const element = (Tag, className) =>
  function MarkdownElement({ node: _node, children, ...props }) {
    return (
      <Tag className={className} {...props}>
        <Cited>{children}</Cited>
      </Tag>
    );
  };

const components = {
  p: element('p', 'my-3 leading-relaxed first:mt-0 last:mb-0'),
  li: element('li', 'my-1 leading-relaxed'),
  ul: element('ul', 'my-3 list-disc space-y-1 pl-5'),
  ol: element('ol', 'my-3 list-decimal space-y-1 pl-5'),
  strong: element('strong', 'font-semibold'),
  em: element('em', 'italic'),
  h1: element('h3', 'mt-5 mb-2 text-base font-semibold'),
  h2: element('h3', 'mt-5 mb-2 text-base font-semibold'),
  h3: element('h4', 'mt-4 mb-1 text-sm font-semibold'),
  blockquote: element('blockquote', 'my-3 border-l-2 border-line pl-4 text-muted'),
};

export function CitationMarkdown({ children }) {
  return <Markdown components={components}>{children}</Markdown>;
}
