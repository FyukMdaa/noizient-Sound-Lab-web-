import {Engine} from "./engine.mjs";

export function renderWav(settings,rate,seconds){
  const frames=Math.round(seconds*rate);
  const bytes=new ArrayBuffer(44+frames*4);
  const view=new DataView(bytes);
  function tag(offset,text){
    for(let i=0;i<text.length;i++) view.setUint8(offset+i,text.charCodeAt(i));
  }
  tag(0,"RIFF");
  view.setUint32(4,bytes.byteLength-8,true);
  tag(8,"WAVEfmt ");
  view.setUint32(16,16,true);
  view.setUint16(20,1,true);
  view.setUint16(22,2,true);
  view.setUint32(24,rate,true);
  view.setUint32(28,rate*4,true);
  view.setUint16(32,4,true);
  view.setUint16(34,16,true);
  tag(36,"data");
  view.setUint32(40,frames*4,true);
  const engine=new Engine(settings,rate);
  try {
    for(let start=0;start<frames;start+=128){
      const count=Math.min(128,frames-start);
      const samples=engine.render(count);
      for(let i=0;i<count;i++){
        const frame=start+i;
        const scale=32767*settings.volume/100*Math.min(1,(frames-frame-1)/(.1*rate));
        view.setInt16(44+frame*4,Math.round(samples[i*2]*scale),true);
        view.setInt16(46+frame*4,Math.round(samples[i*2+1]*scale),true);
      }
    }
    return bytes;
  } finally {engine.close()}
}
