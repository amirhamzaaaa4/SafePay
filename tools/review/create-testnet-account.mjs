// BUILD ONLY. Never executed automatically. No key/password CLI argument is accepted.
import { timingSafeEqual } from 'node:crypto';
import { createKeystore } from './keystore.mjs';
import { ttySecret } from './tty-secret.mjs';
import { pathToFileURL } from 'node:url';
export async function accountCreationHost(args=process.argv.slice(2)){
 if(args.length!==3||args[0]!=='--owner-approved-create-testnet-only'||args[1]!=='--keystore')throw Error('Explicit owner approval and external --keystore path required');
 let first,second;try{
  first=await ttySecret('New TESTNET keystore password: ');second=await ttySecret('Repeat password: ');
  if(first.length!==second.length||!timingSafeEqual(first,second))throw Error('Passwords did not match');
  const address=await createKeystore(args[2],first,{accountGenerationApproved:true});process.stdout.write(address+'\n');
 }finally{first?.fill(0);second?.fill(0);}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){accountCreationHost().catch(()=>{process.stderr.write('Account creation refused\n');process.exitCode=1;});}
