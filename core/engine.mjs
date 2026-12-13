// Shared by the real-time worklet and offline WAV worker.
export class Engine {
  constructor({module,profile,mode,seed,intro,mix,layers,pattern,scene=[],inputs},rate) {
    const api=this.api=new WebAssembly.Instance(module).exports;
    api._initialize?.();
    const input=api.malloc(profile.byteLength);
    const config=api.malloc(20*8);
    new Uint8Array(api.memory.buffer,input,profile.byteLength).set(new Uint8Array(profile));
    new Float64Array(api.memory.buffer,config,20).set([...mix,...layers,pattern]);
    this.handle=api.lab_create(mode==="sleep"?1:0,input,profile.byteLength,rate,seed,intro*60,config);
    api.free(input);
    api.free(config);
    if(!this.handle) throw new Error("音源データを読み込めませんでした");
    scene.forEach((value,i)=>this.set(20+i,value));
    inputs?.forEach((value,i)=>this.set(30+i,value));
    this.buffer=api.malloc(128*8);
    this.samples=new Float32Array(api.memory.buffer,this.buffer,256);
  }
  set(index,value){this.api.lab_mix(this.handle,index,value)}
  render(count){
    this.api.lab_render(this.handle,this.buffer,count);
    return this.samples;
  }
  close(){
    this.api.lab_destroy(this.handle);
    this.api.free(this.buffer);
    this.handle=0;
  }
}
