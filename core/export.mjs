import {renderWav} from "./wav.mjs";

self.onmessage=({data})=>{
  const wav=renderWav(data,48000,data.cycle?(data.mode==="sleep"?184:120):30);
  self.postMessage(wav,[wav]);
};
