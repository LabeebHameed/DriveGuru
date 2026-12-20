"use client"
import {useRef,useState} from "react"
import type {recap} from "./recap"

export function Wrapped({data:d,note,demo=false}:{demo?:boolean,data:ReturnType<typeof recap>,note:string|null}){
 const modal=useRef<HTMLDialogElement>(null)
 const [i,set]=useState(0),[guess,pick]=useState<number|null>(null)
 const start=useRef(0)
 const total=d.km??d.count,unit=d.km===null?"lessons":"km logged"
 const delta=Math.max(1,Math.round(total*.23))
 const choices=[total,total+delta,total+2*delta].map(n=>Math.round(n*10)/10)
 if(total>delta)choices[2]=Math.round((total-delta)*10)/10
 choices.sort((a,b)=>a-b)
 choices.push(...choices.splice(0,Math.floor(total+d.count)%3))
 const cards=[
 ["Graduated","You did it.",d.count+" lessons. One finish line."],
 ["Your guess","How many "+unit+"?",guess===null?"Take a guess before the reveal.":(guess===total?"Exactly! ":"You guessed "+guess+". ")+total+" "+unit+"."],
 ...(d.minutes!==null?[["Wheel time",d.minutes%60 ? Math.floor(d.minutes/60)+"h "+d.minutes%60+"m" : d.minutes/60+" hours","Measured across "+d.timed+" of "+d.count+" lessons."]]:[]),
 ...(d.topics.length?[["Instructor notes","On repeat",d.topics.map(t=>t.label+" · "+t.count+(t.count===1?" lesson":" lessons")).join("\n")]]:[]),
 ...(d.best&&d.best.gain>0?[["Biggest gain",d.best.key.replaceAll("_"," ").replace(/^./,c=>c.toUpperCase()),d.best.first+"/5 → "+d.best.last+"/5 from first to last rating."]]:[]),
 ["Your driving style",d.type,"A playful snapshot of your course."],
 ...(note?[["From your instructor","One last note",note]]:[]),
 ["DriveGuru Wrapped",d.type,d.count+" lessons"+(d.km===null?"":" · "+total+" km logged")]
 ]
 const last=i===cards.length-1
 const [tag,title,body]=cards[i]!
 function next(){if(!last&&(i!==1||guess!==null))set(i+1)}
 function save(){
 const c=document.createElement("canvas");c.width=1080;c.height=1920
 const g=c.getContext("2d")!;g.fillStyle="#132e29";g.fillRect(0,0,1080,1920)
 g.fillStyle="#dbff62";g.font="bold 56px sans-serif";g.fillText(demo ? "DriveGuru / DEMO" : "DriveGuru / WRAPPED",80,160)
 g.font="bold 150px sans-serif";d.type.split(" ").forEach((w,j)=>g.fillText(w,80,640+j*170,920))
 g.font="bold 60px sans-serif";g.fillText(body!,80,1300,920)
 g.setLineDash([90,50]);g.strokeStyle="#dbff62";g.lineWidth=24;g.beginPath();g.moveTo(0,1700);g.lineTo(1080,1520);g.stroke()
 const a=document.createElement("a");a.href=c.toDataURL();a.download="DriveGuru-Wrapped.png";a.click()
 }
 const reset=()=>{set(0);pick(null)}
 return <section className="dg-wrap panel">
 <style>{`
 .dg-wrap{padding:24px;display:grid;gap:12px;justify-items:start}
 .dg-wrap button{font:inherit;font-size:15px;font-weight:650;line-height:1.2;cursor:pointer;border:0;background:transparent;color:inherit;min-height:44px;padding:0 12px;border-radius:24px;transition:transform .18s,background .2s}
 .dg-wrap button:disabled{opacity:.36;cursor:default}
 .dg-wrap button:enabled:active{transform:scale(.96)}
 .dg-wrap button:focus-visible{outline:3px solid #15806c;outline-offset:3px}
 .dg-wrap button.dg-action{background:#123c32;color:white;padding:0 22px}
 .dg-wrap button.dg-action:enabled:hover{background:#20634f}
 .dg-wrap dialog.dg-story{border:0;padding:0;margin:auto;width:min(422px,94vw);max-height:94dvh;background:#f6f8ee;color:#123c32;border-radius:28px;box-shadow:0 20px 80px #001c1955;transition:background .45s}
 .dg-story::backdrop{background:rgba(4,26,23,.83);backdrop-filter:blur(9px)}
 .dg-story[open]{animation:dg-open .32s ease-out}
 .dg-story .dg-frame{display:flex;flex-direction:column;box-sizing:border-box;min-height:min(640px,90dvh);padding:18px clamp(18px,5vw,30px) 26px;gap:16px}
 .dg-story .dg-line{display:flex;align-items:center;justify-content:space-between;gap:4px}
 .dg-story .dg-brand{font-size:16px;font-weight:800;letter-spacing:-.5px}
 .dg-story .dg-brand span{font-weight:450}
 .dg-story .dg-close{font-size:24px;padding:0;width:44px;background:#103d3210}
 .dg-story .dg-track{height:4px;background:#103d321a;overflow:hidden;border-radius:8px}
 .dg-track div{height:100%;background:#20705a;transition:width .45s ease;border-radius:inherit}
 .dg-story .dg-copy{margin:auto 0;padding:8px 0}
 .dg-story small{display:block;font:700 12px/1.4 system-ui;text-transform:uppercase;letter-spacing:1.6px;color:#246452}
 .dg-story h2{font:800 clamp(36px,7vw,54px)/1.02 system-ui;letter-spacing:-.055em;margin:14px 0 16px;text-wrap:balance;overflow-wrap:anywhere}
 .dg-story p{font:450 18px/1.5 system-ui;color:#2c5146;white-space:pre-line;margin:0}
 .dg-story .dg-options{display:flex;gap:10px;margin:20px 0 12px}
 .dg-options button{flex:1;background:#ffffff90;border:1px solid #123c3255}
 .dg-options button:hover{background:white}
 .dg-story .dg-caption{font-size:13px;margin-top:12px}
 .dg-story svg{width:100%;height:clamp(70px,17dvh,132px);margin-bottom:22px}
 .dg-story .dg-route{stroke-dasharray:1;animation:dg-drive .85s ease-out both}
 .dg-story .dg-pin{animation:dg-rise .35s .65s both}
 .dg-story .dg-copy>*:not(svg){animation:dg-rise .42s ease-out both}
 .dg-story .dg-copy h2{animation-delay:.06s}
 .dg-story .dg-copy p{animation-delay:.12s}
 .dg-story .dg-nav{border-top:1px solid #123c3225;padding-top:18px}
 .dg-story .dg-nav button{padding:0 11px}
 .dg-story .dg-nav .dg-action{padding:0 18px}
 @keyframes dg-drive{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}
 @keyframes dg-rise{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}
 @keyframes dg-open{from{opacity:0;transform:scale(.97)}to{opacity:1;transform:none}}
 @media(max-height:750px){.dg-story .dg-frame{gap:10px;padding-block:12px 18px}.dg-story svg{height:72px;margin-bottom:12px}.dg-story h2{font-size:clamp(32px,6vw,42px);margin:10px 0}.dg-story p{font-size:16px}.dg-story .dg-nav{padding-top:10px}.dg-story .dg-options{margin:12px 0 6px}}
 @media(max-height:660px){.dg-story .dg-copy:has(.dg-caption) svg{display:none}}
 @media(max-height:560px){.dg-story svg{display:none}}
 @media(prefers-reduced-motion:reduce){.dg-wrap *, .dg-wrap dialog[open]{animation:none!important;transition:none!important}}
 `}</style>
 {demo&&<p>Demo · Simulated stats and feedback</p>}
 <strong>Graduated · DriveGuru Wrapped</strong>
 <button className="dg-action" onClick={()=>{reset();modal.current?.showModal()}}>Relive my journey →</button>
 <dialog className="dg-story" aria-label="DriveGuru Wrapped" ref={modal} style={{background:["#e5f5dc","#fff0db","#e4efff","#f3edff"][i%4]}}>
 <div className="dg-frame" onTouchStart={e=>start.current=e.touches[0]!.clientX}
 onTouchEnd={e=>{const dx=e.changedTouches[0]!.clientX-start.current;if(dx< -70)next();if(dx>70)set(Math.max(0,i-1))}}>
 <div className="dg-line"><div className="dg-brand">DriveGuru <span>Wrapped</span></div>
 <button className="dg-close" aria-label="Close" onClick={()=>modal.current?.close()}>×</button></div>
 <div className="dg-track" role="progressbar" aria-label="Story progress" aria-valuenow={i+1} aria-valuemin={0} aria-valuemax={cards.length}><div style={{width:(i+1)*100/cards.length+"%"}}/></div>
 <div aria-live="polite" className="dg-copy" key={i}>
 <svg viewBox="0 0 340 132" aria-hidden="true" fill="none">
 <path d="M20 106 C125 106 46 24 152 24 S215 153 320 29" stroke="#123c3214" strokeWidth="32" strokeLinecap="round"/>
 <path className="dg-route" pathLength="1" d="M20 106 C125 106 46 24 152 24 S215 153 320 29" stroke="#165745" strokeWidth="23" strokeLinecap="round"/>
 <path d="M20 106 C125 106 46 24 152 24 S215 153 320 29" stroke="#fff" strokeDasharray="8 8" strokeWidth="2"/>
 <circle cx="20" cy="106" r="6" fill="white"/>
 <circle className="dg-pin" cx="320" cy="29" r="10" stroke="#123c32" strokeWidth="4" fill="#ceff64"/>
 </svg>
 <small>{demo?"Demo · ":""}{i+1} / {cards.length} · {tag}</small>
 <h2>{title}</h2><p key={guess??"guess"}>{body}</p>
 {i===1&&guess===null&&<div className="dg-options">{choices.map(n=><button key={n} onClick={()=>pick(n)}>{n}</button>)}</div>}
 {i===1&&d.km!==null&&<p className="dg-caption">Distance recorded for {d.measured} of {d.count} lessons.</p>}
 </div>
 <div className="dg-nav dg-line"><button disabled={!i} onClick={()=>set(i-1)}>Back</button>
 {last?<><button onClick={reset}>Replay</button><button className="dg-action" onClick={save}>Save card ↓</button></>:<button className="dg-action" disabled={i===1&&guess===null} onClick={next}>Next →</button>}</div>
 </div></dialog></section>
}
