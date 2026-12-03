// CLIENT_URL can hold several origins, separated by commas. An entry like
// https://*.vercel.app also allows every subdomain (useful for preview deployments).
const EXACT = /^https?:\/\/[^\s/*]+$/i;
const WILDCARD = /^https?:\/\/\*\.[^\s/*]+$/i;

const clean = (entry) => entry.trim().replace(/\/+$/, '');

export const parseOrigins = (value) => value.split(',').map(clean).filter(Boolean);

export const isValidOrigin = (entry) => EXACT.test(entry) || WILDCARD.test(entry);

const matches = (entry, origin) => {
  if (!WILDCARD.test(entry)) return entry.toLowerCase() === origin.toLowerCase();
  const [scheme, host] = entry.split('://');
  const suffix = host.slice(1).toLowerCase(); // ".vercel.app"
  const [originScheme, originHost] = origin.toLowerCase().split('://');
  return originScheme === scheme.toLowerCase() && originHost.endsWith(suffix);
};

export const isAllowedOrigin = (origin, allowed) =>
  Boolean(origin) && allowed.some((entry) => matches(entry, origin));
