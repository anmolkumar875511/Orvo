import { CREDIBILITY } from '../../config/credibility.js';
import { getDomain } from '../../utils/source.js';

const { TIERS, HOSTS, PATTERNS } = CREDIBILITY;

const onHost = (host, list) => list.some((h) => host === h || host.endsWith(`.${h}`));
const matches = (host, patterns = []) => patterns.some((p) => p.test(host));

// Blogs and forums are checked first, so "someone.medium.com" is never read as a company site.
const tierOfHost = (host) => {
  if (onHost(host, HOSTS.forum) || matches(host, PATTERNS.forum)) return 'forum';
  if (onHost(host, HOSTS.blog)) return 'blog';
  if (matches(host, PATTERNS.government) || onHost(host, HOSTS.government)) return 'government';
  if (matches(host, PATTERNS.academic)) return 'academic';
  if (onHost(host, HOSTS.peerReviewed)) return 'peerReviewed';
  if (onHost(host, HOSTS.majorNews)) return 'majorNews';
  if (onHost(host, HOSTS.reference)) return 'reference';
  if (host.endsWith('.org')) return 'organization';
  return 'company';
};

export const credibilityOf = (source) => {
  if (source.url?.startsWith('document://')) return { tier: 'document', value: TIERS.document };
  const host = (source.domain || getDomain(source.url)).toLowerCase();
  const tier = tierOfHost(host);
  return { tier, value: TIERS[tier] };
};
