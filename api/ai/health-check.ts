import { createVercelJsonHandler, handleHealthCheck } from '../_lib/core';

export default createVercelJsonHandler(
  'POST',
  async (_req, body) => handleHealthCheck(body),
  { rateLimit: true }
);
