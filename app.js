import {makeAudition,padNames,kit,validPads,pulsePrograms,pulseSettings,pulseNames,validPulse,exportFrames} from "./core/pulse.mjs";
import {programs,programSettings,napSeconds} from "./core/programs.mjs";
import {capture,suggestLevels} from "./core/adapt.mjs";
const $ = id => document.getElementById(id);
const definitions = {
  pulse:{...pulseSettings("steady"),labels:["キックと重低音","打楽器と刻み","持続和音と共鳴"]},
  focus: {layers:[45,21,0,78,32,19,9,22,38,58,42,80,0,0,0,0],pattern:2,mix:[68,43,39], labels:["持続音と上音","背景のざわめき","主音の脈動"]},
  sleep: {layers:[0,21,65,80,15,0,0,9,15,28,28,80,0,0,0,0],pattern:0,mix:[58,44,57], labels:["低い響き","背景の質感","導入のチャイム"]}
};
const layerNames=["低音ビート","テンポ","アタック","タイトさ","さざなみ","Lo-fi クラックル","鳥の声","ざわつき","発生頻度","パンの幅","パンの速さ","クラックルの柔らかさ","雨","風","ピンクノイズ","ブラウンノイズ"];
const sceneNames=["ドローン","五声音階の旋律","倍音の明るさ","呼吸の波","ゆっくりしたゆらぎ","振幅変調の深さ","変調周波数","残響","旋律の左右移動","自動配合の強さ"];
const neutral=[0,0,0,0,0,0,12,0,0,0];
const scenes={focus:[34,27,34,12,36,0,12,26,48,55],sleep:[23,12,14,43,27,0,6,38,23,70]};
let sessionInputs=null;
const instruments={focus:[52,36,94],sleep:[20,24,96]};
const state={tone:instruments.focus.slice(),score:[0,0],program:"",scene:neutral.slice(),inputs:null,layers:definitions.focus.layers.slice(),pattern:2,mode:"focus", mix:definitions.focus.mix.slice(), intro:10, seed:42, volume:30, slots:{A:null,B:null}};
let context,node,master,analyser,animation,startedAt=0,tick=0,generation=0;
const resources=new Map();
const storageKey="noizient.lab.v2";
function notify(message){$("status").textContent=message}
function currentInputs(){
  return state.inputs??sessionInputs??capture(state.mode,definitions[state.mode].mix,ratings());
}
function describeInputs(){
  const [clock,...bias]=currentInputs();
  const minutes=Math.round(clock*14.4)%1440;
  const time=[Math.floor(minutes/60),minutes%60].map(n=>String(n).padStart(2,"0")).join(":");
  $("source").textContent=state.scene[9]===0?"自動配合はオフです":
    (state.inputs?"保存時":sessionInputs?"再生開始時":"現在")+" "+time+" ／ 評価による補正方向 "+
    bias.map(v=>v>50.01?"↑":v<49.99?"↓":"–").join("  ");
}
const grid=Array.from({length:16},()=>$("transport-grid").appendChild(document.createElement("i")));
let audition,preview,previewGain,previewTimer;
function closePreview(){
  clearTimeout(previewTimer);
  preview?.close();
  preview=previewGain=null;
}
async function listenPad(i){
  try{
    if(!master && !preview){
      preview=new AudioContext();
      previewGain=preview.createGain();
      previewGain.gain.value=state.volume/100;
      previewGain.connect(preview.destination);
    }
    const output=master??previewGain,ctx=output.context;
    if(output===previewGain) clearTimeout(previewTimer);
    await ctx.resume();
    const module=await asset("core/engine.wasm");
    if(ctx.state==="closed"||state.mode!=="pulse")return;
    audition??=makeAudition(module,48000);
    const samples=audition(i);
    const source=ctx.createBufferSource();
    source.buffer=ctx.createBuffer(1,samples.length,48000);
    source.buffer.copyToChannel(samples,0);
    source.connect(output);
    source.start();
    $("pad-status").textContent="試聴中　"+padNames[i];
    source.onended=()=>{
      source.disconnect();
      if($("pad-status").textContent==="試聴中　"+padNames[i]) $("pad-status").textContent="";
    };
    if(output===previewGain)previewTimer=setTimeout(closePreview,2000);
  }catch{
    closePreview();
    $("pad-status").textContent="試聴できませんでした";
  }
}
function switchPad(index){
  state.pads[index]=100-state.pads[index];
  node?.port.postMessage({type:"mix",index:52+index,value:state.pads[index]});
  displayPads();persist();
}
const pads=padNames.map((name,i)=>{
  const cell=document.createElement("div"),hit=document.createElement("button"),use=document.createElement("button");
  hit.textContent=name;hit.setAttribute("aria-label",name+"を試聴");
  hit.onclick=()=>listenPad(i);
  use.setAttribute("aria-label",name+"を自動演奏に使用");
  use.onclick=()=>switchPad(i+3);
  cell.append(hit,use);$("pads").append(cell);
  return {hit,use};
});
$("pads-auto").onclick=()=>switchPad(0);
function displayPads(){
  const enabled=!!state.pads[0];
  $("pads-auto").textContent=enabled?"自動演奏 ON":"自動演奏 OFF";
  $("pads-auto").setAttribute("aria-pressed",String(enabled));
  pads.forEach(({use},i)=>{
    const active=!!state.pads[i+3];
    use.setAttribute("aria-pressed",String(active));
    use.textContent=active?"✓":"＋";
  });
  $("pads-empty").hidden=!enabled||state.pads.slice(3).some(Boolean);
}
function showStep(index,pad=-1){
  pads.forEach(({hit},i)=>hit.classList.toggle("sounding",i===pad));
  grid.forEach((cell,i)=>cell.classList.toggle("current",index>=0 && i===index%16));
  $("bar").textContent=index<0?"再生中も切り替えられます":
    (1+Math.floor(index/16))+" 小節目　／　"+(1+Math.floor(index%16/4))+" 拍目";
}
function sendMix(){
  const params=[...state.mix,...state.layers,state.pattern,...state.scene,...currentInputs(),...state.score,...state.tone,...(state.pulse??[]),...(state.pads??[])];
  params.forEach((value,index)=>node?.port.postMessage({type:"mix",index,value}));
}
function updateLength(){
  $("length").options[1].textContent=state.mode==="pulse"?
    "32小節（約"+Math.round(exportFrames({...state,cycle:true},48000)/48000)+"秒）":
    state.mode==="sleep"?"作曲の1周期（184秒）":"作曲の1周期（120秒）";
}
for(const [key,preset] of Object.entries(pulsePrograms)){
  const button=document.createElement("button");
  button.textContent=preset.name;
  button.dataset.key=key;
  button.onclick=()=>{
    const next=pulseSettings(key);
    state.program=key;state.pulse=next.pulse;state.pads=next.pads;state.mix=next.mix;
    state.scene[7]=next.scene[7];
    sendMix();updateMode();persist();
  };
  $("pulse-buttons").append(button);
}
for(const [key,program] of Object.entries(programs)){
  $("program").add(new Option(program.name,key));
}
$("program").onchange=()=>{
  const key=$("program").value;
  if(key) Object.assign(state,programSettings(key));
  else resetMode(state.mode);
  updateMode();persist();
};
let advice=[],lastChanges=[];
function clearAdvice(){
  advice=[];lastChanges=[];
  $("take").disabled=$("undo").disabled=true;
  $("advice").textContent="";
}
$("recommend").onclick=()=>{
  advice=suggestLevels(state,ratings());
  $("take").disabled=!advice.length;
  $("advice").textContent=advice.map(({group,i,baseline,value})=>
    (group==="scene"?sceneNames:layerNames)[i]+" "+baseline+"% → "+value+"%").join(" ／ ")||
    "まだ提案はありません。違う配合で「好き」と「苦手」を記録してください。";
};
function changeLevels(changes,field){
  for(const change of changes){
    const {group,i}=change;
    const value=state[group][i]=change[field];
    node?.port.postMessage({type:"mix",index:(group==="scene"?20:3)+i,value});
  }
  updateMode();persist();
}
$("take").onclick=()=>{
  const selected=advice;
  changeLevels(selected,"value");
  lastChanges=selected;
  $("undo").disabled=false;
  $("advice").textContent="提案を反映しました";
};
$("undo").onclick=()=>{changeLevels(lastChanges,"baseline");$("advice").textContent="元の配合に戻しました"};
function sendScene(){
  [...state.scene,...currentInputs(),...state.score,...state.tone].forEach((value,i)=>node?.port.postMessage({type:"mix",index:20+i,value}));
  updateMode();persist();
}
$("suggest").onclick=()=>{state.scene=scenes[state.mode].slice();state.tone.splice(0,2,...instruments[state.mode].slice(0,2));sendScene()};
$("neutral").onclick=()=>{state.scene=neutral.slice();state.score=[0,0];state.tone.splice(0,2,0,0);sendScene()};
$("refresh").onclick=()=>{
  state.inputs=null;
  // The DSP advances local time from frame zero, so retain a start-time anchor.
  const elapsed=node?context.currentTime-startedAt:0;
  sessionInputs=context?capture(state.mode,definitions[state.mode].mix,ratings(),new Date(Date.now()-elapsed*1000)):null;
  sendScene();
};
function updateMode(){
  clearAdvice();
  $("program").disabled=!!context;
  $("program").value=state.program;
  updateLength();
  const isPulse=state.mode==="pulse";
  for(const id of ["normal-scene","standard-presets","beat-details","intro-row"]) $(id).hidden=isPulse;
  $("pulse-presets").hidden=$("pulse-controls").hidden=!isPulse;
  $(isPulse?"pulse-source":"normal-source").append($("source-tools"));
  $("seed-hint").textContent=isPulse?"シードは停止中に変更できます。":"シードと導入時間は停止中に変更できます。";
  $("pad-bank").hidden=!isPulse;
  if(isPulse){
    displayPads();
    sliders("pad-mix",["装飾音量","鳴らす頻度"],state.pads,1,3,52);
    for(const b of $("pulse-buttons").children) b.setAttribute("aria-pressed",String(b.dataset.key===state.program));
    for(const [id,start,end] of [["groove",0,5],["weight",5,7],["form",7,9],["colour",9,12],["motion",12,13]])
      sliders(id,pulseNames,state.pulse,start,end,39);
    sliders("pulse-room",sceneNames,state.scene,7,8,20);
    sliders("pulse-auto",sceneNames,state.scene,9,10,20);
    sliders("pulse-balance",["自動作曲","自動バランス"],state.score,1,2,34);
  }
  $("program-hint").textContent=(isPulse?pulsePrograms:programs)[state.program]?.hint??"停止中にシナリオを選ぶと、モードと配合が切り替わります。";
  const toneNames=["エレクトリックピアノ","シンセパッド","雨の柔らかさ"];
  sliders("keys",toneNames,state.tone,0,2,36);
  sliders("soft",toneNames,state.tone,2,3,36);
  const scoreNames=["自動作曲","自動バランス"];
  sliders("writing",scoreNames,state.score,0,1,34);
  sliders("balance",scoreNames,state.score,1,2,34);
  for(const mode of ["focus","pulse","sleep"]) $(mode).setAttribute("aria-pressed",String(state.mode===mode));
  $("intro").value=state.intro;
  $("seed").value=state.seed;
  $("volume").value=state.volume;
  $("volume-value").textContent=state.volume+"%";
  $("intro").disabled=!!context||state.mode==="focus";
  $("seed").disabled=!!context;
  $("pattern").value=state.pattern;
  $("gate").hidden=state.pattern!==2;
  sliders("harmony",sceneNames,state.scene,0,3,20);
  sliders("modulation",sceneNames,state.scene,3,7,20);
  sliders("room",sceneNames,state.scene,7,9,20);
  sliders("adaptive",sceneNames,state.scene,9,10,20);
  describeInputs();
  sliders("mix",definitions[state.mode].labels,state.mix,0,3,0);
  sliders("ambient",layerNames,state.layers,4,8,3);
  sliders("textures",layerNames,state.layers,12,16,3);
  sliders("beat",layerNames,state.layers,0,4,3);
  sliders("space",layerNames,state.layers,8,12,3);
}
function sliders(id,names,values,start,end,offset){
  const container=$(id);container.replaceChildren();
  for(let index=start;index<end;index++){
    const title=names[index],param=index+offset;
    const unit=param===4||param===39?" BPM":param===26?" Hz":"%";
    const format=v=>param===47?(v<33?8:v<67?16:32)+" 小節":v+unit;
    const label=document.createElement("label");
    const amount=document.createElement("output");amount.textContent=format(values[index]);
    const slider=document.createElement("input");
    slider.type="range";slider.min=param===4?6:param===26?1:0;slider.max=param===26?20:100;slider.value=values[index];
    if(param===39){slider.min=70;slider.max=130;slider.value=values[index]}
    if(param===47){slider.step=50;slider.value=values[index]<33?0:values[index]<67?50:100}
    slider.setAttribute("aria-label",title);
    slider.setAttribute("aria-valuetext",format(values[index]));
    slider.oninput=()=>{
      clearAdvice();
      values[index]=Number(slider.value);amount.textContent=format(values[index]);
      slider.setAttribute("aria-valuetext",amount.textContent);
      if(param===39) updateLength();
      if(param===29) describeInputs();
      node?.port.postMessage({type:"mix",index:param,value:values[index]});persist();
    };
    label.append(document.createTextNode(title),amount,slider);container.append(label);
  }
}
$("pattern").onchange=()=>{
  state.pattern=Number($("pattern").value);
  $("gate").hidden=state.pattern!==2;
  node?.port.postMessage({type:"mix",index:19,value:state.pattern});persist();
};
function compatible(s){
  const defaults=definitions[s.mode];
  return {pads:s.mode==="pulse"?(s.pads?.slice()??kit(s.program,false)):undefined,pulse:s.mode==="pulse"?s.pulse.slice():undefined,tone:(s.tone??[0,0,90]).slice(),program:s.program??"",score:(s.score??[0,0]).slice(),mode:s.mode,mix:s.mix.slice(),intro:s.intro,seed:s.seed,volume:s.volume,
    scene:(s.scene??neutral).slice(),inputs:s.inputs?.slice()??null,
    layers:(s.layers??defaults.layers).slice(),pattern:s.pattern??defaults.pattern};
}
function validMix(mix){return Array.isArray(mix)&&mix.length===3&&mix.every(v=>Number.isFinite(v)&&v>=0&&v<=100)}
function validSettings(s){
  return s&&typeof s.mode==="string"&&Object.hasOwn(definitions,s.mode)&&validMix(s.mix)&&
    (s.mode==="pulse" ? (typeof s.program==="string"&&Object.hasOwn(pulsePrograms,s.program)&&validPulse(s.pulse)&&(s.pads===undefined||validPads(s.pads))&&
      s.layers?.[0]===0 && s.tone?.[0]===0 && s.tone?.[1]===0 && s.scene?.[0]===0 && s.scene?.[1]===0) :
      s.program===undefined||s.program===""||(typeof s.program==="string"&&Object.hasOwn(programs,s.program)&&programs[s.program].mode===s.mode))&&
    (s.tone===undefined||validMix(s.tone))&&
    (s.score===undefined||(Array.isArray(s.score)&&s.score.length===2&&s.score.every(v=>Number.isFinite(v)&&v>=0&&v<=100)))&&
    (s.layers===undefined||(Array.isArray(s.layers)&&s.layers.length===16&&s.layers[1]>=6&&
      s.layers.every(v=>Number.isFinite(v)&&v>=0&&v<=100)))&&
    (s.scene===undefined||(Array.isArray(s.scene)&&s.scene.length===10&&
      s.scene.every((x,i)=>Number.isFinite(x)&&(i===6?x>=1&&x<=20:x>=0&&x<=100))))&&
    (s.inputs==null||(Array.isArray(s.inputs)&&s.inputs.length===4&&s.inputs.every(x=>Number.isFinite(x)&&x>=0&&x<=100)))&&
    (s.pattern===undefined||[0,1,2].includes(s.pattern))&&
    [2,5,10,20,40].includes(s.intro)&&Number.isInteger(s.seed)&&s.seed>=0&&s.seed<=4294967295&&
    Number.isFinite(s.volume)&&s.volume>=0&&s.volume<=100;
}
function snapshot(){
  const saved=compatible(state);
  if(state.scene[9]>0) saved.inputs=currentInputs().slice();
  return saved;
}
function persist(){try{localStorage.setItem(storageKey,JSON.stringify({schema:"noizient.soundlab/2",settings:compatible(state),slots:state.slots}))}catch{notify("ブラウザに設定を保存できませんでした")}}
function restore(){
  try{
    const saved=JSON.parse(localStorage.getItem(storageKey));
    if(saved?.schema==="noizient.soundlab/2"&&validSettings(saved.settings)){
      Object.assign(state,compatible(saved.settings));
      if(saved.slots) for(const key of ["A","B"]) if(validSettings(saved.slots[key])) state.slots[key]=compatible(saved.slots[key]);
    }
  }catch{}
}
function stop(){
  closePreview();
  showStep(-1);
  generation++;$("program").disabled=false;
  cancelAnimationFrame(animation);clearInterval(tick);
  if(node){node.port.postMessage({type:"close"});node.disconnect();node=null}
  if(context){context.close();context=null}
  master=null;analyser=null;sessionInputs=null;describeInputs();
  $("intro").disabled=state.mode==="focus";$("seed").disabled=false;
  $("play").textContent="再生";$("play").disabled=false;$("clock").textContent="00:00";
  notify("停止中");
}
function asset(path){
  if(!resources.has(path)){
    resources.set(path,fetch(path).then(async response=>{
      if(!response.ok)throw new Error(path+" を読み込めませんでした。ビルド手順を確認してください。");
      const bytes=await response.arrayBuffer();
      return path.endsWith(".wasm")?WebAssembly.compile(bytes):bytes;
    }).catch(error=>{resources.delete(path);throw error}));
  }
  return resources.get(path);
}
async function loadResources(mode){
  const [module,profile]=await Promise.all([asset("core/engine.wasm"),
    mode==="pulse"?undefined:asset("assets/"+mode+".bin")]);
  return {module,profile};
}
async function play(){
  if(node){stop();return}
  const requested=++generation;
  $("play").disabled=true;notify("音源を準備中");
  try{
    const current=new AudioContext();context=current;
    $("program").disabled=true;$("intro").disabled=true;$("seed").disabled=true;
    await current.resume();
    const {module,profile}=await loadResources(state.mode);
    if(requested!==generation)return;
    await current.audioWorklet.addModule("core/processor.js");
    if(requested!==generation){await current.close();return}
    master=current.createGain();master.gain.value=state.volume/100;
    analyser=current.createAnalyser();analyser.fftSize=2048;
    analyser.connect(master);master.connect(current.destination);
    sessionInputs=capture(state.mode,definitions[state.mode].mix,ratings());describeInputs();

    node=new AudioWorkletNode(current,"noizient-engine",{
      numberOfInputs:0,numberOfOutputs:1,outputChannelCount:[2],
      processorOptions:{module,profile,...snapshot(),inputs:currentInputs()}
    });
    node.port.onmessage=({data})=>{
      if(requested===generation && Number.isInteger(data.step) && !document.hidden)showStep(data.step,data.pad);
      if(requested===generation && data==="finished"){stop();notify("Power Napが終了しました")}
    };
    node.onprocessorerror=()=>{if(requested!==generation)return;stop();notify("音声処理を開始できませんでした")};

    node.connect(analyser);
    startedAt=current.currentTime;tick=setInterval(()=>{
      if(!context)return;
      const elapsed=Math.floor(context.currentTime-startedAt);
      const seconds=state.program==="nap"?Math.max(0,napSeconds-elapsed):elapsed;
      $("clock").textContent=(state.program==="nap"?"残り ":"")+String(Math.floor(seconds/60)).padStart(2,"0")+":"+String(seconds%60).padStart(2,"0");
    },250);
    $("play").textContent="停止";$("play").disabled=false;notify("再生中");
    draw();
  }catch(error){if(requested!==generation)return;stop();notify(error.message||"音声を開始できませんでした")}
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
function resetMode(mode){
  if(mode==="pulse"){Object.assign(state,pulseSettings("steady"));return}
  state.pulse=state.pads=undefined;
  Object.assign(state,{mode,tone:instruments[mode].slice(),program:"",score:[0,0],inputs:null,scene:neutral.slice(),
    layers:definitions[mode].layers.slice(),pattern:definitions[mode].pattern,mix:definitions[mode].mix.slice()});
}
const lastMode=new Map();
for(const mode of ["focus","pulse","sleep"]) $(mode).onclick=()=>{
  if(state.mode===mode)return;
  lastMode.set(state.mode,compatible(state));
  stop();
  if(lastMode.has(mode)){
    const {volume,seed}=state;
    Object.assign(state,lastMode.get(mode),{volume,seed});
  }else resetMode(mode);
  updateMode();persist();
};
$("play").onclick=play;
$("volume").oninput=()=>{state.volume=Number($("volume").value);$("volume-value").textContent=state.volume+"%";previewGain?.gain.setTargetAtTime(state.volume/100,preview.currentTime,.05);master?.gain.setTargetAtTime(state.volume/100,context.currentTime,.05);persist()};
$("intro").onchange=()=>{state.intro=Number($("intro").value);persist()};
$("seed").onchange=()=>{let value=Number($("seed").value);if(!Number.isInteger(value)||value<0||value>4294967295){$("seed").value=state.seed;notify("シードは0〜4294967295の整数で入力してください");return}state.seed=value;persist()};
for(const key of ["A","B"]){
  $("save-"+key.toLowerCase()).onclick=()=>{state.slots[key]=snapshot();persist();$("compare-status").textContent=key+"に現在の設定を保存しました"};
  $("use-"+key.toLowerCase()).onclick=()=>{
    const saved=state.slots[key];if(!saved){$("compare-status").textContent=key+"は未保存です";return}
    if(saved.mode!==state.mode||saved.seed!==state.seed||saved.intro!==state.intro){
      $("compare-status").textContent="モード・シード・導入時間が異なるため適用できません";return;
    }
    if((saved.program==="nap")!==(state.program==="nap")){
      $("compare-status").textContent="Power Napは同じ終了タイマーの設定と比較できます";return;
    }
    state.pads=saved.pads?.slice();
    state.pulse=saved.pulse?.slice();
    state.tone=saved.tone.slice();state.program=saved.program;state.score=saved.score.slice();
    state.scene=saved.scene.slice();state.inputs=saved.inputs?.slice()??null;
    state.mix=saved.mix.slice();state.layers=saved.layers.slice();state.pattern=saved.pattern;
    sendMix();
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
    for(const key of ["A","B"]) if(data.slots?.[key]!=null){if(!validSettings(data.slots[key]))throw new Error("比較設定が不正です");slots[key]=compatible(data.slots[key])}
    stop();lastMode.clear();Object.assign(state,compatible(data.settings),{slots});updateMode();persist();notify("設定を読み込みました");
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
  for(const entry of entries){const p=document.createElement("p");p.textContent=new Date(entry.time).toLocaleString()+"　"+(entry.sign>0?"好き":"苦手")+"　"+(pulsePrograms[entry.settings.program]?.name??entry.settings.mode);box.append(p)}
};
document.addEventListener("visibilitychange",()=>{if(!document.hidden&&node){cancelAnimationFrame(animation);draw()}});
window.addEventListener("pagehide",stop);
$("wav").onclick=async()=>{
  const settings={...snapshot(),cycle:$("length").value==="cycle"},button=$("wav");
  button.disabled=true;button.textContent="生成中…";
  let worker;
  try{
    const {module,profile}=await loadResources(settings.mode);
    worker=new Worker("core/export.mjs",{type:"module"});
    const bytes=await new Promise((resolve,reject)=>{
      worker.onmessage=e=>resolve(e.data);
      worker.onerror=worker.onmessageerror=reject;
      worker.postMessage({...settings,module,profile});
    });
    download("noizient-"+(settings.program||settings.mode)+"-"+settings.seed+".wav",new Blob([bytes],{type:"audio/wav"}));
  }catch{notify("WAVを書き出せませんでした")}
  finally{worker?.terminate();button.disabled=false;button.textContent="WAVを書き出す"}
};
restore();updateMode();
if(state.slots.A||state.slots.B) $("compare-status").textContent=["A","B"].filter(k=>state.slots[k]).join("・")+" 保存済み";
