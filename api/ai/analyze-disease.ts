import { createVercelJsonHandler, handleAnalyzeDisease } from '../_lib/core';

export default createVercelJsonHandler(
  'POST',
  async (_req, body) => handleAnalyzeDisease(body),
  { rateLimit: true }
);
