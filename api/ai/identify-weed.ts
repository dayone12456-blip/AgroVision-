import { createVercelJsonHandler, handleIdentifyWeed } from '../_lib/core';

export default createVercelJsonHandler(
  'POST',
  async (_req, body) => handleIdentifyWeed(body),
  { rateLimit: true }
);
