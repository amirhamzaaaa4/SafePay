// Password input is TTY-only, no echo, no environment/argument/file fallback.
import { StringDecoder } from 'node:string_decoder';
export function ttySecret(label,{input=process.stdin,output=process.stderr}={}){
 if(!input.isTTY||!output.isTTY||typeof input.setRawMode!=='function')throw Error('Private TTY input required');
 return new Promise((resolve,reject)=>{
  const wasRaw=input.isRaw,wasPaused=input.isPaused(),decoder=new StringDecoder('utf8');let text='';
  const done=(error)=>{input.off('data',data);input.off('error',failure);input.setRawMode(!!wasRaw);if(wasPaused)input.pause();output.write('\n');const value=Buffer.from(text,'utf8');text='';if(error){value.fill(0);reject(Error('Private TTY input refused'));}else resolve(value);};
  const failure=()=>done(true);
  const data=chunk=>{for(const ch of decoder.write(Buffer.isBuffer(chunk)?chunk:Buffer.from(chunk))){if(ch==='\u0003'||ch==='\u0004')return done(true);if(ch==='\r'||ch==='\n')return done(false);if(ch==='\u007f'||ch==='\b'){text=Array.from(text).slice(0,-1).join('');continue;}if(ch<' ')return done(true);text+=ch;if(Buffer.byteLength(text)>256)return done(true);}};
  output.write(label);input.setRawMode(true);input.on('data',data);input.once('error',failure);input.resume();
 });
}
