import { createVercelJsonHandler, handleChat } from '../_lib/core';

export default createVercelJsonHandler(
  'POST',
  async (_req, body) => handleChat(body),
  { rateLimit: true }
);
