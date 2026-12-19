"use client";

import { QRCodeSVG } from "qrcode.react";
import { useState } from "react";
import { run } from "./actions";

export function Stickers({cars}:{cars:{id:string;qr:string;name:string;regNumber:string;assigned:Date|null;status:string;owner:string|null}[]}) {
  const [error,setError] = useState("");
  return <section className="mt-6">
    <div className="mb-4 flex justify-between"><h2 className="font-semibold">Vehicle QR stickers</h2>
      <button className="text-primary print:hidden" onClick={()=>window.print()}>Print stickers</button></div>
    {error && <p role="alert">{error}</p>}
    <div className="grid gap-4 sm:grid-cols-3">{cars.map(c=>{
      const since = c.assigned?.toISOString();
      return <article key={c.id} className="break-inside-avoid rounded-xl border bg-card p-4 text-center">
        <QRCodeSVG className="mx-auto" size={160} marginSize={4} value={"driveguru:vehicle:"+c.qr}/>
        <strong>{c.name} · {c.regNumber}</strong>
        <div className="grid gap-2 text-sm print:hidden">
          <p>{c.status==="in_service"?"In repair":c.owner?"On road":"Available"} {c.owner && "· "+c.owner}</p>
          {since && <><p>Since {new Date(since).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})} IST</p>
            <button onClick={async()=>{if(confirm("Force release? This clears everyone on board and interrupts any running lesson."))setError(await run("release",c.id,since));}}>Force release</button></>}
          {!since && c.status==="in_service" && <button onClick={async()=>{if(confirm("Repairs complete?"))setError(await run("clear",c.id));}}>Clear repair</button>}
          <button className="text-primary" onClick={async()=>{if(confirm("Replace this code? The old sticker will stop working."))setError(await run("rotate",c.id));}}>Replace QR</button>
        </div>
      </article>;
    })}</div>
  </section>;
}
