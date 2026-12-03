import { env } from '../config/env.js';
import { isDbReady } from '../config/db.js';

// Always answers 200 while the process is alive, so a short database hiccup does not make the
// host restart the server. The db field says what is going on.
export const dbState = () => {
  if (isDbReady()) return 'up';
  return env.MONGO_URI ? 'down' : 'off';
};

export const check = (_req, res) => {
  res.json({
    status: 'ok',
    db: dbState(),
    readOnly: env.READ_ONLY,
    uptime: Math.round(process.uptime()),
    ts: Date.now(),
  });
};
