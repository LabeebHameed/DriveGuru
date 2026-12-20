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
 ...(d.minutes!==null?[["Wheel time",Math.floor(d.minutes/60)+"h "+d.minutes%60+"m","Measured across "+d.timed+" of "+d.count+" lessons."]]:[]),
 ...(d.topics.length?[["Instructor notes","On repeat",d.topics.map(t=>t.label+" · "+t.count+" lessons").join("\n")]]:[]),
 ...(d.best&&d.best.gain>0?[["Biggest gain",d.best.key.replaceAll("_"," "),d.best.first+"/5 → "+d.best.last+"/5 from first to last rating."]]:[]),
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
 return <section className="panel p-5">
 {demo && <p>Demo · Simulated stats and instructor feedback</p>}
 <strong>Graduated · DriveGuru Wrapped</strong>
 <button className="block p-3 underline" onClick={()=>{set(0);pick(null);modal.current?.showModal()}}>Relive my journey →</button>
 <dialog ref={modal} className="m-auto w-full max-w-md rounded-3xl backdrop:bg-black/80">
 <div className="flex min-h-[85dvh] flex-col justify-between gap-6 p-7 text-black" style={{background:["#dcff69","#ffae86","#bfb2ff"][i%3]}}
 onTouchStart={e=>start.current=e.touches[0]!.clientX}
 onTouchEnd={e=>{const dx=e.changedTouches[0]!.clientX-start.current;if(dx< -70)next();if(dx>70)set(Math.max(0,i-1))}}>
 <header className="flex items-center justify-between">{demo ? "DEMO" : "DG"} / {i+1} of {cards.length}<button className="p-3" onClick={()=>modal.current?.close()}>Close</button></header>
 <progress className="w-full accent-black" value={i+1} max={cards.length}/>
 <div key={i} aria-live="polite" ref={el=>{if(el&&!matchMedia("(prefers-reduced-motion: reduce)").matches)el.animate([{transform:"translateY(24px)",opacity:0},{transform:"none",opacity:1}],350)}}>
 <small className="uppercase tracking-widest">{tag}</small>
 <h2 className="my-5 text-5xl font-black tracking-tight break-words">{title}</h2>
 <p className="whitespace-pre-line text-xl">{body}</p>
 {i===1&&guess===null&&choices.map(n=><button className="mr-2 mt-4 rounded-full border p-4" key={n} onClick={()=>pick(n)}>{n}</button>)}
 {i===1&&d.km!==null&&<p className="mt-4">Distance recorded for {d.measured} of {d.count} lessons.</p>}
 </div>
 <footer className="flex justify-between"><button disabled={!i} onClick={()=>set(i-1)}>Back</button>
 {last?<><button onClick={()=>{pick(null);set(0)}}>Replay</button><button onClick={save}>Save card ↓</button></>:<button className="rounded-full bg-black px-6 py-4 text-white disabled:opacity-40" disabled={i===1&&guess===null} onClick={next}>Next →</button>}</footer>
 </div></dialog></section>
}
