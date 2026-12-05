// Independent compatibility check of compiler settings and disassembled runtime.
import { readFileSync } from 'node:fs';
const forbidden = new Map([[0x49, 'BLOBHASH'], [0x4a, 'BLOBBASEFEE'], [0x5c, 'TLOAD'], [0x5d, 'TSTORE'], [0x5e, 'MCOPY']]);
for (const name of ['SafePayVault', 'BaselineVault']) {
  const a = JSON.parse(readFileSync(`contracts/out/${name}.sol/${name}.json`, 'utf8'));
  const metadata = typeof a.metadata === 'string' ? JSON.parse(a.metadata) : a.metadata;
  if (metadata.settings.evmVersion !== 'shanghai') throw new Error(`${name}: compiler target is not Shanghai`);
  const code = Buffer.from(a.deployedBytecode.object.replace(/^0x/, ''), 'hex');
  const metadataLength = code.readUInt16BE(code.length - 2);
  const metadataStart = code.length - metadataLength - 2;
  const hasCborMap = metadataStart >= 0 && code[metadataStart] >= 0xa0 && code[metadataStart] <= 0xbf;
  const end = hasCborMap ? metadataStart : code.length;
  for (let i = 0; i < end; ++i) {
    const opcode = code[i];
    if (forbidden.has(opcode)) throw new Error(`${name}: forbidden ${forbidden.get(opcode)} at ${i}`);
    if (opcode >= 0x60 && opcode <= 0x7f) i += opcode - 0x5f;
  }
  if (code.length > 24576) throw new Error(`${name}: exceeds EVM runtime size limit`);
  console.log(`${name}: Shanghai runtime check passed (${code.length} bytes)`);
}
