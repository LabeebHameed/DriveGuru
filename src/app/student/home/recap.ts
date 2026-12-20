export function recap(rows: {km:number|null,minutes:number|null,remarks:string|null,skills:Record<string,number>}[]) {
 const recorded=rows.filter(r=>r.km!=null && r.km>=0)
 const timed=rows.filter(r=>r.minutes!=null && r.minutes>0)
 const topics = Object.entries({Mirrors:/mirror/i,Parking:/park/i,Clutch:/clutch/i,Braking:/brak/i,Steering:/steer/i,Signals:/signal/i})
 .map(([label,re])=>({label,count:rows.filter(r=>re.test(r.remarks||"")).length}))
 .filter(t=>t.count>0).sort((a,b)=>b.count-a.count).slice(0,3)
 const gains=Array.from(new Set(rows.flatMap(r=>Object.keys(r.skills)))).flatMap(key=>{
 const scores=rows.map(r=>r.skills[key]).filter((x):x is number=>x!=null && x>=1 && x<=5)
 if(scores.length<2)return []
 const first=scores[0]!, last=scores[scores.length-1]!
 return [{key,first,last,gain:last-first}]
 }).sort((a,b)=>b.gain-a.gain)
 const best=gains[0]
 const type=gains.some(s=>s.key.includes("parking")&&s.last===5)?"Parking Picasso":
 gains.filter(s=>["braking","lane_discipline","traffic_signals"].includes(s.key)&&s.last>=4).length>=2?"Wreck-less Driver":
 best && best.gain>=2?"Comeback Kid":gains.some(s=>s.key==="clutch_control"&&s.last===5)?"Clutch Whisperer":"Road Explorer"
 return {type,topics,best,count:rows.length,measured:recorded.length,km:recorded.length?Math.round(recorded.reduce((sum,r)=>sum+r.km!,0)*10)/10:null,
 minutes:timed.length?Math.round(timed.reduce((sum,r)=>sum+r.minutes!,0)):null,timed:timed.length}
}
