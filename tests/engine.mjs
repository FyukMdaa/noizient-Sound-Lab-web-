import fs from 'node:fs';
import assert from 'node:assert/strict';
const wasm=fs.readFileSync('core/engine.wasm');
const module=await WebAssembly.compile(wasm);
function render(mode,rate,seed) {
  const instance=new WebAssembly.Instance(module,{env:{},wasi_snapshot_preview1:{proc_exit(){throw Error('exit')},fd_write(){return 0},fd_close(){return 0},fd_seek(){return 0}}});
  const api=instance.exports;
  api._initialize?.();
  const bytes=fs.readFileSync('assets/'+mode+'.bin');
  const ptr=api.malloc(bytes.length);
  new Uint8Array(api.memory.buffer,ptr,bytes.length).set(bytes);
  const engine=api.lab_create(mode==='sleep'?1:0,ptr,bytes.length,rate,seed,120);
  assert.ok(engine);
  api.free(ptr);
  const out=api.malloc(128*8);
  const result=[];
  for(let block=0;block<100;block++){
    api.lab_render(engine,out,128);
    const samples=new Float32Array(api.memory.buffer,out,256);
    for(const sample of samples){assert.ok(Number.isFinite(sample)&&Math.abs(sample)<=1);result.push(sample)}
  }
  api.lab_destroy(engine);api.free(out);
  assert.ok(result.some(v=>Math.abs(v)>1e-8));
  return result;
}
for(const mode of ['focus','sleep'])for(const rate of [44100,48000]){
  const first=render(mode,rate,42);
  assert.deepEqual(first,render(mode,rate,42));
  assert.notDeepEqual(first,render(mode,rate,43));
  console.log(mode,rate,'passed');
}

import {renderWav} from '../core/wav.mjs';
import {Engine} from '../core/engine.mjs';
const settings={module,profile:fs.readFileSync('assets/focus.bin'),mode:'focus',
  intro:10,seed:42,mix:[0,0,0],layers:Array(16).fill(0),pattern:0,volume:100};
for(const rate of [44100,48000]){
  const silent=renderWav(settings,rate,1);
  assert.ok(new Int16Array(silent,44).every(x=>x===0));
  for(let i=12;i<16;i++){
    const layers=settings.layers.slice();
    layers[i]=80;
    const options={...settings,layers};
    const wav=renderWav(options,rate,1);
    assert.equal(wav.byteLength,44+rate*4);
    assert.equal(new DataView(wav).getUint32(24,true),rate);
    assert.deepEqual(wav,renderWav(options,rate,1));
    assert.notDeepEqual(wav,renderWav({...options,seed:43},rate,1));
    const pcm=new Int16Array(wav,44);
    assert.equal(pcm.at(-1),0);
    assert.ok(pcm.some(x=>Math.abs(x)>100));
    const engine=new Engine(settings,rate);
    engine.set(i+3,80);
    const first=engine.render(128);
    for(let n=0;n<128;n++) assert.equal(Math.round(first[n]*32767)+0,pcm[n]);
    engine.close();
  }
  console.log('isolated textures and WAV',rate,'passed');
}
