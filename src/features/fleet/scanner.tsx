"use client";

import { useEffect, useRef, useState } from "react";

export function Scanner({ accept }: { accept: (code: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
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
          setMessage("Camera unavailable. Open in a browser using HTTPS or localhost.");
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
        if (!stopped) setMessage("Camera unavailable. Check camera permission and try again.");
        stop();
      }
    }
    start();
    return stop;
  }, []);
  return <>
    <video ref={video} muted playsInline className="max-h-56 w-full rounded-xl bg-black object-contain"/>
    <p role="status" className="my-2 text-sm">{message}</p>
  </>;
}
