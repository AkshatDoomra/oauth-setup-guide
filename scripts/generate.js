// Build a library guide from the command line: npm run generate -- "GitHub" "Gmail"
import { existsSync } from 'node:fs';
import { investigate } from '../lib/agent.js';
import { saveGuide } from '../lib/store.js';

if (existsSync('.env')) process.loadEnvFile('.env');
// Library guides are saved as files in the project, never to cloud storage.
delete process.env.BLOB_READ_WRITE_TOKEN;
delete process.env.BLOB_STORE_ID;

for (const app of process.argv.slice(2)) {
  try {
    const guide = await investigate(app, (message) => console.log(`[${app}] ${message}`));
    await saveGuide(guide);
    console.log(`[${app}] saved data/guides/${guide.slug}.json`);
  } catch (e) {
    console.error(`[${app}] ${e.message}`);
    process.exitCode = 1;
  }
}
