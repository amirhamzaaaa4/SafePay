import { readFileSync } from 'node:fs';
const solidity = readFileSync('contracts/src/VaultControls.sol', 'utf8');
const names = solidity.match(/enum Reason\s*\{([^}]+)\}/s)[1].split(',').map(x => x.trim()).filter(Boolean);
const ui = readFileSync('web/app.mjs', 'utf8').match(/const reasons = \[([^\]]+)\]/)[1].split(',').map(x => x.trim().replace(/^'|'$/g, ''));
if (JSON.stringify(names) !== JSON.stringify(ui)) throw new Error('UI reason codes differ from Solidity enum');
if (names.includes('VENDOR_TIMELOCKED') || names.some(n => n.includes('SIGNATURE'))) throw new Error('Unimplemented reason label');
console.log(`Verified ${names.length} UI reason names against contract enum; pending change is VENDOR_FROZEN.`);
