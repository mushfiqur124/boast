// Prints the prompt /api/roast would send to Gemini for a competition, without calling Gemini.
// Usage: npx tsx scripts/roast-preview.ts <competition code or id> [mild|medium|savage]
import { existsSync } from 'node:fs';
import type { Spice } from '../src/lib/roast';
import { HttpError, SYSTEM_PROMPT, buildOutputSchema, buildUserMessage, createSupabase, gatherRoastInput } from '../api/roast.js';

if (existsSync('.env')) process.loadEnvFile('.env');

const [ref, spiceArg] = process.argv.slice(2);
if (!ref) {
  console.error('Usage: npx tsx scripts/roast-preview.ts <competition code or id> [mild|medium|savage]');
  process.exit(1);
}
const spice: Spice = spiceArg === 'mild' || spiceArg === 'savage' ? spiceArg : 'medium';

try {
  const input = await gatherRoastInput(createSupabase(), ref);
  console.log('===== SYSTEM =====\n' + SYSTEM_PROMPT);
  console.log('\n===== USER =====\n' + buildUserMessage(input, spice));
  if (process.argv.includes('--schema')) console.log('\n===== OUTPUT SCHEMA =====\n' + JSON.stringify(buildOutputSchema(input), null, 2));
} catch (error) {
  if (error instanceof HttpError) {
    console.error(`[${error.status}] ${error.message}`);
    process.exit(2);
  }
  throw error;
}
