import { createVercelJsonHandler, handleGroundingSearch } from '../_lib/core';

export default createVercelJsonHandler(
  'POST',
  async (_req, body) => handleGroundingSearch(body),
  { rateLimit: true }
);
