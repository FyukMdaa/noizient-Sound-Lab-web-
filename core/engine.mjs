import {napSeconds,napGain} from "./programs.mjs";
// Shared by the real-time worklet and offline WAV worker.
export class Engine {
  constructor({module,profile,mode,seed,intro,mix,layers,pattern,scene=[],inputs,program,pulse,pads,score=[],tone=[0,0,90]},rate) {
    const api=this.api=new WebAssembly.Instance(module).exports;
    api._initialize?.();
    const size=mode==="pulse"?0:profile.byteLength;
    const input=size?api.malloc(size):0;
    const config=api.malloc(20*8);
    if(size) new Uint8Array(api.memory.buffer,input,size).set(new Uint8Array(profile));
    new Float64Array(api.memory.buffer,config,20).set([...mix,...layers,pattern]);
    this.handle=api.lab_create(mode==="pulse"?2:mode==="sleep"?1:0,input,size,rate,seed,intro*60,config);
    api.free(input);
    api.free(config);
    if(!this.handle) throw new Error("音源データを読み込めませんでした");
    scene.forEach((value,i)=>this.set(20+i,value));
    inputs?.forEach((value,i)=>this.set(30+i,value));
    score.forEach((value,i)=>this.set(34+i,value));
    tone.forEach((value,i)=>this.set(36+i,value));
    pulse?.forEach((value,i)=>this.set(39+i,value));
    pads?.forEach((value,i)=>this.set(52+i,value));
    this.rate=rate;
    this.remaining=program==="nap"?rate*napSeconds:Infinity;
    this.buffer=api.malloc(128*8);
    this.samples=new Float32Array(api.memory.buffer,this.buffer,256);
  }
  set(index,value){this.api.lab_mix(this.handle,index,value)}
  render(count){
    this.api.lab_render(this.handle,this.buffer,count);
    if(this.remaining<=this.rate*45+count){
      for(let i=0;i<count;i++){
        const gain=napGain((this.remaining-i-1)/this.rate);
        this.samples[2*i]*=gain;
        this.samples[2*i+1]*=gain;
      }
    }
    this.remaining=Math.max(0,this.remaining-count);
    return this.samples;
  }
  close(){
    this.api.lab_destroy(this.handle);
    this.api.free(this.buffer);
    this.handle=0;
  }
}
