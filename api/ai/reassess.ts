import { createVercelJsonHandler, handleReassess } from '../_lib/core';

export default createVercelJsonHandler(
  'POST',
  async (_req, body) => handleReassess(body),
  { rateLimit: true }
);
