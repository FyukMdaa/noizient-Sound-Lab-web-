export const programs={
  deep:{name:"Deep Focus",mode:"focus",intro:10,mix:[54,42,28],layers:[24,32,8,76,0,0,0,15,29,26,23,80,26,8,21,0],
    tone:[64,43,94],scene:[21,10,25,9,24,0,12,29,26,56],score:[100,72],hint:"低音ビートに合わせて、エレピが短いフレーズを繰り返します。"},
  reading:{name:"Reading",mode:"focus",intro:10,mix:[43,35,18],layers:[0,21,0,70,8,0,0,10,20,20,24,80,42,0,16,0],
    tone:[45,34,98],scene:[14,7,18,5,20,0,12,23,18,40],score:[100,85],hint:"柔らかな雨と静かなエレピ。ビートは入れていません。"},
  relax:{name:"Relax",mode:"sleep",intro:20,mix:[51,46,40],layers:[0,21,0,80,42,5,12,6,38,55,23,74,0,38,0,12],
    tone:[0,0,90],scene:[38,42,36,34,51,0,6,48,53,36],score:[90,60],hint:"波と風の上で、和音と旋律がゆっくり移ります。"},
  nap:{name:"Power Nap",mode:"sleep",intro:5,mix:[55,36,25],layers:[0,21,0,80,12,0,0,0,18,20,20,80,15,15,0,28],
    tone:[24,25,96],scene:[20,8,9,44,22,0,6,24,13,82],score:[100,80],hint:"20分で自動停止。最後の45秒で消音します。アラームは鳴りません。"}
};

export function programSettings(key){
  const {mode,intro,mix,layers,scene,score,tone}=programs[key];
  return {program:key,mode,intro,mix:mix.slice(),layers:layers.slice(),scene:scene.slice(),
    tone:tone.slice(),score:score.slice(),inputs:null,pattern:0};
}

export const napSeconds=1200;
export function napGain(remainingSeconds){
  const t=Math.min(1,Math.max(0,remainingSeconds/45));
  return t*t*(3-2*t);
}
