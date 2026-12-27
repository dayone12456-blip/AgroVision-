import { createVercelJsonHandler, handleHealth } from './_lib/core';

export default createVercelJsonHandler('GET', async () => handleHealth());
