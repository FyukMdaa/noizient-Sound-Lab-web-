class NoizientProcessor extends AudioWorkletProcessor {
  constructor(options) {
    super();
    const {module,profile,mode,seed,intro}=options.processorOptions;
    const instance=new WebAssembly.Instance(module,{env:{},wasi_snapshot_preview1:{
      proc_exit(){throw new Error("WASM終了")},
      fd_write(){return 0},fd_close(){return 0},fd_seek(){return 0}
    }});
    this.api=instance.exports;
    if(this.api._initialize) this.api._initialize();
    const input=this.api.malloc(profile.byteLength);
    new Uint8Array(this.api.memory.buffer,input,profile.byteLength).set(new Uint8Array(profile));
    this.engine=this.api.lab_create(mode==="sleep"?1:0,input,profile.byteLength,sampleRate,seed,intro*60);
    this.api.free(input);
    if(!this.engine) throw new Error("音源データを読み込めませんでした");
    this.buffer=this.api.malloc(128*2*4);
    this.port.onmessage=event=>{
      if(event.data.type==="mix") this.api.lab_mix(this.engine,event.data.index,event.data.value);
      if(event.data.type==="close") {
        this.api.lab_destroy(this.engine);
        this.api.free(this.buffer);
        this.engine=0;
      }
    };
  }
  process(inputs,outputs) {
    if(!this.engine) return false;
    const output=outputs[0], count=output[0].length;
    if(count>128) return false;
    this.api.lab_render(this.engine,this.buffer,count);
    const samples=new Float32Array(this.api.memory.buffer,this.buffer,count*2);
    for(let i=0;i<count;i++) {
      output[0][i]=samples[2*i];
      if(output[1]) output[1][i]=samples[2*i+1];
    }
    return true;
  }
}
registerProcessor("noizient-engine",NoizientProcessor);
