export const programs={
  deep:{name:"Deep Focus",mode:"focus",intro:10,mix:[69,48,32],layers:[24,32,8,76,0,0,0,15,29,26,23,80,26,8,21,0],
    scene:[30,19,25,9,24,0,12,16,26,56],score:[100,72],hint:"一定の低音ビートと雨。旋律の間に長い休みを置きます。"},
  reading:{name:"Reading",mode:"focus",intro:10,mix:[54,38,18],layers:[0,21,0,70,8,0,0,10,20,20,24,80,42,0,16,0],
    scene:[16,9,18,5,20,0,12,11,18,40],score:[100,85],hint:"雨を中心に、拍を抜いて旋律と左右の動きを抑えます。"},
  relax:{name:"Relax",mode:"sleep",intro:20,mix:[51,46,40],layers:[0,21,0,80,42,5,12,6,38,55,23,74,0,38,0,12],
    scene:[38,42,36,34,51,0,6,48,53,36],score:[90,60],hint:"波と風の上で、和音と旋律がゆっくり移ります。"},
  nap:{name:"Power Nap",mode:"sleep",intro:5,mix:[55,36,25],layers:[0,21,0,80,12,0,0,0,18,20,20,80,15,15,0,28],
    scene:[20,8,9,44,22,0,6,24,13,82],score:[100,80],hint:"20分で自動停止。最後の45秒で消音します。アラームは鳴りません。"}
};

export function programSettings(key){
  const {mode,intro,mix,layers,scene,score}=programs[key];
  return {program:key,mode,intro,mix:mix.slice(),layers:layers.slice(),scene:scene.slice(),
    score:score.slice(),inputs:null,pattern:0};
}

export const napSeconds=1200;
export function napGain(remainingSeconds){
  const t=Math.min(1,Math.max(0,remainingSeconds/45));
  return t*t*(3-2*t);
}
