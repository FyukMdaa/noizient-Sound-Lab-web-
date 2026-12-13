import {exportFrames} from "./pulse.mjs";
import {renderWav} from "./wav.mjs";

self.onmessage=({data})=>{
  const wav=renderWav(data,48000,exportFrames(data,48000)/48000);
  self.postMessage(wav,[wav]);
};
