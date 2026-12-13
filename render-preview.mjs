import { writeFileSync } from 'node:fs';
const T = await import('./src/lib/emailTemplates.ts').catch(async () => await import('./dist/emailTemplates.mjs'));
