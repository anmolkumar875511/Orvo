export const check = (_req, res) => {
  res.json({ status: 'ok', uptime: Math.round(process.uptime()), ts: Date.now() });
};
