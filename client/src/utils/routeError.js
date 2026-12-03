// A page chunk that no longer exists after a new deploy is the most common cause.
const STALE_CHUNK = /dynamically imported module|importing a module script|loading chunk/i;

export const describeRouteError = (error) =>
  STALE_CHUNK.test(error?.message ?? '')
    ? 'Orvo was updated while this tab was open. Reload to get the new version.'
    : 'Something went wrong while showing this page.';
