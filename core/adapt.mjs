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
