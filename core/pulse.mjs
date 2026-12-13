// Controls 39..51, in Pulse::Param order.
export const pulseNames=["テンポ","刻みの密度","シンコペーション","スウィング","ゴーストノート","低音の厚み","打音の柔らかさ","変奏","反復の長さ","共鳴","ステレオ幅","高域の明るさ","時間による変化"];
export const pulsePrograms={
  steady:{name:"Steady Pulse",hint:"まっすぐな4拍と、控えめな裏拍。",mix:[76,46,42],room:22,
    pulse:[120,78,0,0,12,64,70,22,100,48,58,36,0]},
  broken:{name:"Broken Pulse",hint:"キックを裏拍にずらし、小さな打音を挟みます。",mix:[77,56,44],room:27,
    pulse:[110,88,94,22,54,63,69,61,0,60,68,41,0]},
  atmospheric:{name:"Atmospheric Pulse",hint:"低音を抑え、和声の揺れと打音の余韻を広げます。",mix:[42,34,83],room:76,
    pulse:[110,44,24,12,18,47,90,42,50,86,91,21,24]},
  adaptive:{name:"Adaptive Pulse",hint:"32小節で規則的な拍から裏拍へ移り、元の拍へ戻ります。空間は24小節で変化します。",mix:[72,52,56],room:42,
    pulse:[120,85,14,9,31,68,77,68,100,74,76,46,100]}
};
export function pulseSettings(program){
  const p=pulsePrograms[program];
  return {mode:"pulse",program,pads:kit(program),mix:p.mix.slice(),pulse:p.pulse.slice(),intro:10,pattern:0,
    layers:[0,21,0,70,0,0,0,0,30,38,24,80,0,0,0,0],tone:[0,0,90],
    scene:[0,0,0,0,0,0,12,p.room,0,0],score:[0,100],inputs:null};
}
export function validPulse(values){
  return Array.isArray(values)&&values.length===pulseNames.length&&values.every((v,i)=>
    Number.isFinite(v)&&(i===0?v>=70&&v<=130:v>=0&&v<=100));
}
export function exportFrames(data,rate){
  if(!data.cycle) return rate*30;
  if(data.mode==="pulse") return Math.round(rate*32*4*60/data.pulse[0]);
  return rate*(data.mode==="sleep"?184:120);
}

export const padNames=["木片","陶器","フェルト鍵盤","ミュート弦","ガラス","水滴","ブラシ","逆再生風"];
const kits={
  steady:[62,52,0,2,3,6],
  broken:[74,73,0,1,3,5,6],
  atmospheric:[65,48,2,4,5,7],
  adaptive:[68,62,0,1,2,3,4,5,6,7]
};
export function kit(program,enabled=true){
  const [volume,density,...keys]=kits[program];
  return [enabled?100:0,volume,density,...padNames.map((_,i)=>keys.includes(i)?100:0)];
}
export function validPads(a){
  return Array.isArray(a)&&a.length===11&&a.every((v,i)=>i===1||i===2?
    Number.isFinite(v)&&v>=0&&v<=100:v===0||v===100);
}
export function makeAudition(module,rate){
  const api=new WebAssembly.Instance(module).exports;
  api._initialize?.();
  const count=Math.ceil(rate*1.6),ptr=api.malloc(count*4);
  const samples=new Float32Array(api.memory.buffer,ptr,count);
  const cache=[];
  return key=>{
    if(!Number.isInteger(key)||key<0||key>=8)throw new RangeError("pad");
    if(!cache[key]){
      api.lab_pad(key,rate,ptr,count);
      cache[key]=samples.slice();
    }
    return cache[key];
  };
}
