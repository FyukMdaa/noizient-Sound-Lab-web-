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
  return {mode:"pulse",program,mix:p.mix.slice(),pulse:p.pulse.slice(),intro:10,pattern:0,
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
