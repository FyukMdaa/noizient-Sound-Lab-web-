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

import {capture} from '../core/adapt.mjs';
const noon=new Date(2026,0,1,12);
const base=[68,43,39];
const rating={sign:1,settings:{mode:"focus",mix:[85,15,39]}};
assert.deepEqual(capture("sleep",base,[rating],noon),[50,50,50,50]);
const learned=capture("focus",base,[rating],noon);
assert.ok(learned[1]>50 && learned[2]<50 && learned[3]===50);
assert.deepEqual(capture("focus",base,[rating,...Array(30).fill({...rating,sign:-1})],noon),
  capture("focus",base,Array(30).fill({...rating,sign:-1}),noon));
for(const mode of ['focus','sleep']){
  const preset=JSON.parse(fs.readFileSync('presets/'+mode+'-scene.json'));
  const profile=fs.readFileSync('assets/'+mode+'.bin');
  const scene=preset.settings.scene.slice();
  scene[5]=45;
  const options={...preset.settings,module,profile,scene};
  for(const rate of [44100,48000]){
    const wav=renderWav(options,rate,1);
    assert.deepEqual(wav,renderWav(options,rate,1));
    for(let i=0;i<10;i++){
      const changed=scene.slice();
      changed[i]=i===6?2:0;
      assert.notDeepEqual(wav,renderWav({...options,scene:changed},rate,1),'inactive control '+i);
    }
    assert.notDeepEqual(wav,renderWav({...options,inputs:learned},rate,1));
    const off={...options,scene:[0,0,0,0,0,0,12,0,0,0]};
    assert.deepEqual(renderWav(off,rate,1),renderWav({...off,scene:undefined,inputs:learned},rate,1));
    const mute={...settings,mode,profile,scene:[0,0,90,90,90,90,5,90,90,90],inputs:learned};
    assert.ok(new Int16Array(renderWav(mute,rate,1),44).every(x=>x===0));
    console.log('scene',mode,rate,'passed');
  }
}

import {programs,programSettings,napSeconds,napGain} from '../core/programs.mjs';
import {suggestLevels} from '../core/adapt.mjs';
assert.equal(napGain(45),1);
assert.equal(napGain(22.5),.5);
assert.equal(napGain(0),0);
for(const key of Object.keys(programs)){
  const preset=programSettings(key);
  const profile=fs.readFileSync('assets/'+preset.mode+'.bin');
  const options={...preset,profile,module,seed:42,volume:50,inputs:learned};
  const muted=programSettings(key);
  muted.scene.fill(0);
  const feedback=[{settings:preset,sign:1},{settings:muted,sign:-1}];
  assert.deepEqual(suggestLevels(preset,feedback.slice(0,1)),[]);
  const advice=suggestLevels(preset,feedback);
  assert.ok(advice.length>0 && advice.length<=3);
  assert.ok(advice.every(c=>c.group==="scene" && c.value>c.baseline && c.value<=c.baseline+8));
  for(const rate of [44100,48000]){
    const wav=renderWav(options,rate,1);
    assert.deepEqual(wav,renderWav(options,rate,1));
    for(const score of [[0,preset.score[1]],[preset.score[0],0]]){
      assert.ok(!Buffer.from(wav).equals(Buffer.from(renderWav({...options,score},rate,1))));
    }
    const engine=new Engine(options,rate);
    assert.equal(engine.remaining,key==="nap"?rate*napSeconds:Infinity);
    if(key==="nap"){
      engine.remaining=75;
      assert.ok(engine.render(128).slice(148).every(x=>x===0));
      assert.equal(engine.remaining,0);
    }
    engine.close();
  }
  console.log(key,"passed");
}

for(const rate of [44100,48000]){
  const piano={...settings,tone:[70,0,90]};
  const keys=renderWav(piano,rate,2);
  assert.deepEqual(keys,renderWav(piano,rate,2));
  assert.ok(new Int16Array(keys,44).some(x=>Math.abs(x)>150));
  assert.ok(new Int16Array(renderWav({...settings,tone:[0,60,90]},rate,2),44).some(x=>Math.abs(x)>150));
  const rain=settings.layers.slice();
  rain[12]=100;
  function rainPower(softness){
    const samples=new Int16Array(renderWav({...settings,layers:rain,tone:[0,0,softness]},rate,2),44);
    let power=0,high=0;
    for(let i=rate;i<samples.length;i++){
      power+=samples[i]**2;
      high+=(samples[i]-samples[i-2])**2;
    }
    return {power,high};
  }
  const dry=rainPower(0),soft=rainPower(98);
  assert.ok(soft.power>0 && soft.power<.5*dry.power && soft.high<.12*dry.high);
  const relax={...settings,...programSettings('relax'),profile:fs.readFileSync('assets/sleep.bin')};
  assert.deepEqual(renderWav(relax,rate,1),renderWav({...relax,tone:[0,0,0]},rate,1));
}

import {pulsePrograms,pulseSettings,validPulse,exportFrames} from '../core/pulse.mjs';
assert.ok(!validPulse([110]));
assert.ok(!validPulse([131,...Array(12).fill(50)]));
for(const program of Object.keys(pulsePrograms)){
  const preset=pulseSettings(program);
  assert.ok(validPulse(preset.pulse));
  for(const rate of [44100,48000]){
    const options={...preset,module,seed:42,volume:50};
    assert.equal(exportFrames({...options,cycle:true},rate),Math.round(rate*7680/options.pulse[0]));
    const wav=renderWav(options,rate,2);
    assert.deepEqual(wav,renderWav(options,rate,2));
    assert.ok(!Buffer.from(wav).equals(Buffer.from(renderWav({...options,seed:41},rate,2))));
    const muted=renderWav({...options,mix:[0,0,0]},rate,1);
    assert.ok(new Int16Array(muted,44).every(v=>v===0));
    const engine=new Engine(options,rate);
    const reference=new Engine(options,rate);
    for(let block=0;block<800;block++){
      if(block===400){
        for(const e of [engine,reference]){e.set(39,130);e.set(41,95);e.set(51,100)}
      }
      const samples=engine.render(128);
      const first=reference.render(29).slice(0,58);
      const rest=reference.render(99).slice(0,198);
      assert.deepEqual(samples.slice(0,58),first);
      assert.deepEqual(samples.slice(58),rest);
      assert.ok(samples.every(v=>Number.isFinite(v)&&Math.abs(v)<1));
    }
    assert.ok(engine.api.lab_step(engine.handle)>12);
    engine.close();reference.close();
    console.log(program,rate,'Pulse passed');
  }
}
import {makeAudition,kit,validPads} from '../core/pulse.mjs';
assert.ok(validPads(kit("steady")));
assert.ok(!validPads([100,70]));
for(const rate of [44100,48000]){
  const audition=makeAudition(module,rate);
  const distinct=new Set();
  for(let key=0;key<8;key++){
    const sound=audition(key);
    assert.ok(sound.every(v=>Number.isFinite(v)&&Math.abs(v)<.5));
    assert.ok(sound.slice(-128).every(v=>v===0));
    const energy=sound.reduce((sum,v)=>sum+v*v,0);
    assert.ok(energy>0);
    distinct.add(energy);
  }
  assert.equal(distinct.size,8);
  const options={...pulseSettings("broken"),module,seed:42,volume:60};
  const legacy=Buffer.from(renderWav({...options,pads:undefined},rate,3));
  const withPads=pads=>Buffer.from(renderWav({...options,pads},rate,3));
  assert.ok(legacy.equals(withPads(kit("broken",false))));
  assert.ok(legacy.equals(withPads([100,75,100,...Array(8).fill(0)])));
  assert.ok(!legacy.equals(withPads(options.pads)));
}
