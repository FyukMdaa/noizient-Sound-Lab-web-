// A signed deviation from the mode's reference mix. Neutral priors temper sparse feedback.
export function capture(mode,base,records,now=new Date()){
  const recent=records.filter(r=>r?.settings?.mode===mode && [1,-1].includes(r.sign) &&
    Array.isArray(r.settings.mix) && r.settings.mix.length===3 &&
    r.settings.mix.every(v=>Number.isFinite(v)&&v>=0&&v<=100)).slice(-30);
  const bias=base.map((ref,i)=>{
    let total=0, weight=3;
    recent.forEach(({sign,settings},j)=>{
      const w=.4+.6*(j+1)/recent.length;
      total+=w*sign*Math.tanh((settings.mix[i]-ref)/20);
      weight+=w;
    });
    return 50+50*total/weight;
  });
  return [(now.getHours()*60+now.getMinutes())/14.4,...bias];
}

// Compare within a mode, weighting the selected scenario more strongly.
// Only adjustable sound levels participate. Never introduce muted sounds or AM.
export function suggestLevels(current,records){
  const rows=records.filter(r=>r?.settings?.mode===current.mode && [1,-1].includes(r.sign)).slice(-30);
  const changes=[];
  for(const [group,indices] of [["layers",[0,4,5,6,7,12,13,14,15]],["scene",[0,1,2,3,4,7,8]]]){
    for(const i of indices){
      const baseline=current[group][i];
      if(!baseline) continue;
      let likes=0,dislikes=0,good=0,bad=0;
      rows.forEach(({settings,sign},j)=>{
        const value=settings[group]?.[i];
        if(!Number.isFinite(value)||value<0||value>100) return;
        const weight=(.4+.6*(j+1)/rows.length)*(settings.program===current.program?1:.5);
        if(sign>0){likes+=weight;good+=weight*value}
        else {dislikes+=weight;bad+=weight*value}
      });
      if(!likes||!dislikes) continue;
      const confidence=Math.min(likes,dislikes);
      const diff=good/likes-bad/dislikes;
      const delta=Math.round(Math.max(-8,Math.min(8,diff*.35*confidence/(confidence+2))));
      const value=Math.min(100,Math.max(1,baseline+delta));
      if(value!==baseline) changes.push({group,i,baseline,value});
    }
  }
  return changes.sort((a,b)=>Math.abs(b.value-b.baseline)-Math.abs(a.value-a.baseline)).slice(0,3);
}
