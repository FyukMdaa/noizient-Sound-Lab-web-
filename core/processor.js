import {Engine} from "./engine.mjs";

class NoizientProcessor extends AudioWorkletProcessor {
  constructor(options) {
    super();
    this.pulse=options.processorOptions.mode==="pulse";
    this.step=-1;
    this.engine=new Engine(options.processorOptions,sampleRate);
    this.port.onmessage=({data})=>{
      if(data.type==="mix") this.engine.set(data.index,data.value);
      if(data.type==="close") this.engine.close();
    };
  }
  process(inputs,outputs) {
    if(!this.engine.handle) return false;
    const left=outputs[0][0], right=outputs[0][1];
    for(let offset=0;offset<left.length;offset+=128) {
      const count=Math.min(128,left.length-offset);
      const samples=this.engine.render(count);
      for(let i=0;i<count;i++) {
        left[offset+i]=samples[2*i];
        if(right) right[offset+i]=samples[2*i+1];
      }
    }
    if(this.pulse){
      const step=this.engine.api.lab_step(this.engine.handle);
      if(step!==this.step){this.step=step;this.port.postMessage({step,pad:this.engine.api.lab_lastpad(this.engine.handle)})}
    }
    if(this.engine.remaining===0){
      this.port.postMessage("finished");
      return false;
    }
    return true;
  }
}
registerProcessor("noizient-engine",NoizientProcessor);
