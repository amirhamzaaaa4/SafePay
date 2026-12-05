import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const vendor = resolve(root, 'contracts/lib/openzeppelin-contracts');
const pin = JSON.parse(readFileSync(resolve(vendor, 'PIN.json')));
if (pin.commit !== '69c8def5f222ff96f2b5beff05dfba996368aa79') throw new Error('Unexpected OpenZeppelin pin');
for (const f of pin.files) {
  const bytes = readFileSync(resolve(vendor, f.path));
  const blob = createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
  if (blob !== f.git_blob_sha) throw new Error(`Vendored source mismatch: ${f.path}`);
}
const frozen = JSON.parse(readFileSync(resolve(root, 'benchmark/FREEZE.json')));
const hash = createHash('sha256').update(readFileSync(resolve(root, frozen.spec))).digest('hex');
if (hash !== frozen.sha256) throw new Error('Frozen benchmark changed');
console.log(`Inputs verified: ${pin.files.length} OpenZeppelin blobs; frozen benchmark ${hash}`);
