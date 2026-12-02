const DEFAULT_MAX_SNIPPET = 600;

export const getDomain = (url) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
};

const toIso = (value) => {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime()) ? date.toISOString() : null;
};

// Common shape for anything an agent can cite. Matches the Source model fields.
export const makeSource = ({
  url,
  title,
  snippet = '',
  publishedAt,
  domain,
  maxSnippet = DEFAULT_MAX_SNIPPET,
}) => ({
  url,
  title: title?.trim() || url,
  domain: domain ?? getDomain(url),
  publishedAt: toIso(publishedAt),
  snippet: snippet.replace(/\s+/g, ' ').trim().slice(0, maxSnippet),
});
