import {renderWav} from "./wav.mjs";

self.onmessage=({data})=>{
  const wav=renderWav(data,48000,30);
  self.postMessage(wav,[wav]);
};
