const $ = id => document.getElementById(id);
const definitions = {
  focus: {mix:[68,43,39], labels:["持続音と上音","背景のざわめき","主音の脈動"]},
  sleep: {mix:[58,44,57], labels:["低い響き","背景の質感","導入のチャイム"]}
};
const state={mode:"focus", mix:definitions.focus.mix.slice(), intro:10, seed:42, volume:30, slots:{A:null,B:null}};
let context,node,master,analyser,animation,startedAt=0,tick=0,generation=0;
let resources;
const storageKey="noizient.lab.v2";
function notify(message){$("status").textContent=message}
function updateMode(){
  for(const mode of ["focus","sleep"]) $(mode).setAttribute("aria-pressed",String(state.mode===mode));
  $("intro").value=state.intro;
  $("seed").value=state.seed;
  $("volume").value=state.volume;
  $("volume-value").textContent=state.volume+"%";
  const container=$("mix");container.replaceChildren();
  definitions[state.mode].labels.forEach((title,index)=>{
    const label=document.createElement("label");
    const amount=document.createElement("output");amount.textContent=state.mix[index]+"%";
    const slider=document.createElement("input");slider.type="range";slider.min=0;slider.max=100;slider.value=state.mix[index];
    slider.setAttribute("aria-label",title);
    slider.oninput=()=>{
      state.mix[index]=Number(slider.value);amount.textContent=slider.value+"%";
      node?.port.postMessage({type:"mix",index,value:state.mix[index]});persist();
    };
    label.append(document.createTextNode(title),amount,slider);container.append(label);
  });
}
function validMix(mix){return Array.isArray(mix)&&mix.length===3&&mix.every(v=>Number.isFinite(v)&&v>=0&&v<=100)}
function validSettings(s){
  return s&&Object.hasOwn(definitions,s.mode)&&validMix(s.mix)&&
    [2,5,10,20,40].includes(s.intro)&&Number.isInteger(s.seed)&&s.seed>=0&&s.seed<=4294967295&&
    Number.isFinite(s.volume)&&s.volume>=0&&s.volume<=100;
}
function snapshot(){return {mode:state.mode,mix:state.mix.slice(),intro:state.intro,seed:state.seed,volume:state.volume}}
function persist(){try{localStorage.setItem(storageKey,JSON.stringify({schema:"noizient.soundlab/2",settings:snapshot(),slots:state.slots}))}catch{notify("ブラウザに設定を保存できませんでした")}}
function restore(){
  try{
    const saved=JSON.parse(localStorage.getItem(storageKey));
    if(saved?.schema==="noizient.soundlab/2"&&validSettings(saved.settings)){
      Object.assign(state,saved.settings,{mix:saved.settings.mix.slice()});
      if(saved.slots) for(const key of ["A","B"]) if(validSettings(saved.slots[key])) state.slots[key]=saved.slots[key];
    }
  }catch{}
}
function stop(){
  generation++;
  cancelAnimationFrame(animation);clearInterval(tick);
  if(node){node.port.postMessage({type:"close"});node.disconnect();node=null}
  if(context){context.close();context=null}
  $("play").textContent="再生";$("play").disabled=false;$("clock").textContent="00:00";
  notify("停止中");
}
async function loadResources(){
  if(!resources) resources=Promise.all(["core/engine.wasm","assets/focus.bin","assets/sleep.bin"].map(async path=>{
    const response=await fetch(path);
    if(!response.ok) throw new Error(path+" を読み込めませんでした。ビルド手順を確認してください。");
    return response.arrayBuffer();
  })).then(async ([wasm,focus,sleep])=>({module:await WebAssembly.compile(wasm),focus,sleep}))
    .catch(error=>{resources=null;throw error});
  return resources;
}
async function play(){
  if(node){stop();return}
  const requested=++generation;
  $("play").disabled=true;notify("音源を準備中");
  try{
    const current=new AudioContext();context=current;
    await current.resume();
    const {module,focus,sleep}=await loadResources();
    if(requested!==generation)return;
    await current.audioWorklet.addModule("core/processor.js");
    if(requested!==generation){await current.close();return}
    master=current.createGain();master.gain.value=state.volume/100;
    analyser=current.createAnalyser();analyser.fftSize=2048;
    analyser.connect(master);master.connect(current.destination);
    const profile=(state.mode==="focus"?focus:sleep).slice(0);
    node=new AudioWorkletNode(current,"noizient-engine",{
      numberOfInputs:0,numberOfOutputs:1,outputChannelCount:[2],
      processorOptions:{module,profile,mode:state.mode,seed:state.seed,intro:state.intro}
    });
    node.onprocessorerror=()=>{stop();notify("音声処理を開始できませんでした")};
    state.mix.forEach((value,index)=>node.port.postMessage({type:"mix",index,value}));
    node.connect(analyser);
    startedAt=current.currentTime;tick=setInterval(()=>{
      if(!context)return;
      const seconds=Math.floor(context.currentTime-startedAt);
      $("clock").textContent=String(Math.floor(seconds/60)).padStart(2,"0")+":"+String(seconds%60).padStart(2,"0");
    },250);
    $("play").textContent="停止";$("play").disabled=false;notify("再生中");
    draw();
  }catch(error){stop();notify(error.message||"音声を開始できませんでした")}
}
function draw(){
  if(!analyser)return;
  const data=new Uint8Array(analyser.frequencyBinCount);analyser.getByteFrequencyData(data);
  const canvas=$("spectrum"),pen=canvas.getContext("2d"),w=canvas.width,h=canvas.height;
  pen.fillStyle="#132027";pen.fillRect(0,0,w,h);pen.fillStyle="#88c9c0";
  const bars=96;
  for(let i=0;i<bars;i++){
    const start=Math.floor(Math.pow(i/bars,2)*data.length);
    const end=Math.max(start+1,Math.floor(Math.pow((i+1)/bars,2)*data.length));
    let sum=0;for(let j=start;j<end;j++)sum+=data[j];
    const height=(sum/(end-start))/255*h;
    pen.fillRect(i*w/bars,h-height,w/bars-3,height);
  }
  animation=requestAnimationFrame(draw);
}
for(const mode of ["focus","sleep"]) $(mode).onclick=()=>{
  if(state.mode===mode)return;
  stop();state.mode=mode;state.mix=definitions[mode].mix.slice();updateMode();persist();
};
$("play").onclick=play;
$("volume").oninput=()=>{state.volume=Number($("volume").value);$("volume-value").textContent=state.volume+"%";master?.gain.setTargetAtTime(state.volume/100,context.currentTime,.05);persist()};
$("intro").onchange=()=>{state.intro=Number($("intro").value);persist()};
$("seed").onchange=()=>{let value=Number($("seed").value);if(!Number.isInteger(value)||value<0||value>4294967295){$("seed").value=state.seed;notify("シードは0〜4294967295の整数で入力してください");return}state.seed=value;persist()};
for(const key of ["A","B"]){
  $("save-"+key.toLowerCase()).onclick=()=>{state.slots[key]=snapshot();persist();$("compare-status").textContent=key+"に現在の設定を保存しました"};
  $("use-"+key.toLowerCase()).onclick=()=>{
    const saved=state.slots[key];if(!saved){$("compare-status").textContent=key+"は未保存です";return}
    if(saved.mode!==state.mode||saved.seed!==state.seed||saved.intro!==state.intro){
      $("compare-status").textContent="モード・シード・導入時間が異なるため適用できません";return;
    }
    state.mix=saved.mix.slice();state.mix.forEach((value,index)=>node?.port.postMessage({type:"mix",index,value}));
    updateMode();persist();$("compare-status").textContent=key+"の配合を適用しました";
  };
}
function download(filename,blob){const link=document.createElement("a");const url=URL.createObjectURL(blob);link.href=url;link.download=filename;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
$("export").onclick=()=>download("noizient-soundlab.json",new Blob([JSON.stringify({schema:"noizient.soundlab/2",settings:snapshot(),slots:state.slots},null,2)],{type:"application/json"}));
$("import").onclick=()=>$("file").click();
$("file").onchange=async event=>{
  try{
    const file=event.target.files[0];if(!file)return;
    const data=JSON.parse(await file.text());
    if(data.schema!=="noizient.soundlab/2"||!validSettings(data.settings))throw new Error("設定の形式が不正です");
    const slots={A:null,B:null};
    for(const key of ["A","B"]) if(data.slots?.[key]!=null){if(!validSettings(data.slots[key]))throw new Error("比較設定が不正です");slots[key]=data.slots[key]}
    stop();Object.assign(state,data.settings,{mix:data.settings.mix.slice(),slots});updateMode();persist();notify("設定を読み込みました");
  }catch(error){notify(error.message||"設定を読み込めませんでした")}
  event.target.value="";
};
function ratings(){try{const value=JSON.parse(localStorage.getItem("noizient.lab.ratings")||"[]");return Array.isArray(value)?value:[]}catch{return []}}
for(const [id,sign] of [["like",1],["dislike",-1]]) $(id).onclick=()=>{
  if(!node){notify("再生中に評価できます");return}
  try{const records=ratings();records.push({time:new Date().toISOString(),sign,settings:snapshot()});localStorage.setItem("noizient.lab.ratings",JSON.stringify(records.slice(-200)));notify(sign>0?"「好き」を記録しました":"「苦手」を記録しました")}catch{notify("評価を保存できませんでした")}
};
$("history").onclick=()=>{
  const box=$("records");if(box.childNodes.length){box.replaceChildren();return}
  const entries=ratings().slice().reverse();
  if(!entries.length){box.textContent="評価はまだありません";return}
  for(const entry of entries){const p=document.createElement("p");p.textContent=new Date(entry.time).toLocaleString()+"　"+(entry.sign>0?"好き":"苦手")+"　"+entry.settings.mode;box.append(p)}
};
document.addEventListener("visibilitychange",()=>{if(!document.hidden&&node){cancelAnimationFrame(animation);draw()}});
window.addEventListener("pagehide",stop);
restore();updateMode();
