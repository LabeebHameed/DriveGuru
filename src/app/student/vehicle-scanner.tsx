"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

export function VehicleScanner({ scan, demo }: { scan: (code: string) => void; demo: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  const callback = useRef(scan);
  const [message, setMessage] = useState("Opening camera…");
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => { callback.current = scan; }, [scan]);

  useEffect(() => {
    let closed = false;
    let stream: MediaStream | undefined;
    let timer: number | undefined;
    const player = video.current!;
    function stop() {
      closed = true;
      clearInterval(timer);
      stream?.getTracks().forEach(track => track.stop());
      if (player.srcObject === stream) player.srcObject = null;
    }
    function fail(text: string) {
      if (!closed) {
        setMessage(text);
        setFailed(true);
      }
      stop();
    }
    async function start() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          return fail("Camera access needs HTTPS or localhost. Open DriveGuru in a secure browser.");
        }
        const { default: decode } = await import("@/features/student/vendor/jsqr.mjs");
        if (closed) return;
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 } }, audio: false,
        });
        if (closed) return stop();
        player.srcObject = stream;
        await player.play();
        if (closed) return stop();
        setMessage("Center the vehicle’s QR sticker in the frame.");
        const canvas = document.createElement("canvas");
        const context = canvas.getContext("2d", { willReadFrequently: true });
        if (!context) return fail("Camera preview unavailable.");
        timer = window.setInterval(() => {
          if (closed || player.readyState < 2) return;
          const side = Math.min(player.videoWidth, player.videoHeight);
          if (!side) return;
          const size = Math.min(640, side);
          if (canvas.width !== size) canvas.width = canvas.height = size;
          context.drawImage(player, (player.videoWidth-side)/2, (player.videoHeight-side)/2,
            side, side, 0, 0, size, size);
          const code = decode(context.getImageData(0, 0, size, size).data, size, size);
          if (code) {
            stop();
            callback.current(code.data.slice(0, 128));
          }
        }, 220);
      } catch {
        fail("Camera unavailable. Allow camera access and try again.");
      }
    }
    void start();
    return stop;
  }, [attempt]);

  return <>
    <video ref={video} playsInline muted hidden={failed} aria-label="Vehicle sticker camera"
      className="mx-auto my-3 aspect-square w-full max-w-64 rounded-2xl bg-black object-cover" />
    <p className="my-3 text-sm" role="status">{message}</p>
    {failed && <Button variant="outline" onClick={() => {
      setFailed(false);
      setMessage("Opening camera…");
      setAttempt(n => n+1);
    }}>Retry camera</Button>}
    {demo && <label className="mt-3 block cursor-pointer rounded-full bg-accent-tint p-3 text-sm font-medium text-primary">
      Test with a sticker image
      <input type="file" accept="image/*" className="sr-only" onChange={async event => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (!file) return;
        const url = URL.createObjectURL(file);
        try {
          const image = new Image();
          image.src = url;
          await image.decode();
          const canvas = document.createElement("canvas");
          canvas.width = canvas.height = 640;
          const context = canvas.getContext("2d")!;
          context.fillStyle = "white";
          context.fillRect(0, 0, 640, 640);
          const scale = 640 / Math.max(image.width, image.height);
          context.drawImage(image, 0, 0, image.width * scale, image.height * scale);
          const { default: decode } = await import("@/features/student/vendor/jsqr.mjs");
          const qr = decode(context.getImageData(0,0,640,640).data,640,640);
          if (!qr) throw new Error();
          if (video.current) callback.current(qr.data.slice(0,128));
        } catch {
          setMessage("No readable QR found. Try a clearer image.");
        } finally {
          URL.revokeObjectURL(url);
        }
      }} />
    </label>}
  </>;
}
