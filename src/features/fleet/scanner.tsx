"use client";

import { CameraOff } from "lucide-react";
import { useEffect, useRef, useState } from "react";

export function Scanner({ accept }: { accept: (code: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [attempt, retry] = useState(0);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("Opening camera…");
  const callback = useRef(accept);
  useEffect(() => { callback.current = accept; }, [accept]);
  useEffect(() => {
    let stopped = false, timer = 0;
    let stream: MediaStream | undefined;
    const player = video.current!;
    function stop() {
      stopped = true;
      clearInterval(timer);
      stream?.getTracks().forEach(track => track.stop());
    }
    async function start() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          setError("Camera unavailable. Open DriveGuru in a browser on HTTPS or localhost.");
          return;
        }
        const { default: decode } = await import("jsqr");
        if (stopped) return;
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        if (stopped) return stop();
        player.srcObject = stream;
        await player.play();
        if (stopped) return;
        setMessage("Center the vehicle’s QR code in the frame.");
        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
        timer = window.setInterval(() => {
          if (player.readyState < 2) return;
          canvas.width = Math.min(640, player.videoWidth);
          canvas.height = canvas.width * player.videoHeight / player.videoWidth;
          ctx.drawImage(player, 0, 0, canvas.width, canvas.height);
          const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const qr = decode(data.data, data.width, data.height);
          if (!qr) return;

          stop();
          callback.current(qr.data);
        }, 250);
      } catch {
        if (!stopped) setError("Check your camera permission and close any other app using the camera.");
        stop();
      }
    }
    start();
    return stop;
  }, [attempt]);
  return <>
    <video ref={video} hidden={!!error} muted playsInline className="mt-3 max-h-56 w-full rounded-xl bg-black object-contain"/>
    {error ? <div className="my-3 grid justify-items-center gap-3 rounded-2xl bg-muted p-4 text-center">
      <CameraOff size={24} className="text-warn"/>
      <p role="alert" className="text-sm">{error}</p>
      <button type="button" className="rounded-full border bg-card px-4 text-sm font-medium"
        onClick={() => { setError(""); setMessage("Opening camera…"); retry(value => value + 1); }}>Retry camera</button>
    </div> : <p role="status" className="mt-3 text-center text-sm text-muted-foreground">{message}</p>}
  </>;
}
