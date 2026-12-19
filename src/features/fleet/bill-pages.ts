// Send only resized page images to Clairic. Keep the original bill for admin review.
export async function billPages(file: File) {
  const data = new FormData();
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { alpha: false })!;
  let size = 0;
  async function append() {
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/jpeg", 0.86));
    if (!blob || blob.size > 4000000 || (size += blob.size) > 5000000) throw Error();
    data.append("page", blob, "page.jpg");
  }
  if (file.type === "application/pdf") {
    const pdf = await import("pdfjs-dist");
    pdf.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
    const task = pdf.getDocument({ data: await file.arrayBuffer() });
    try {
      const doc = await task.promise;
      if (doc.numPages > 4) throw Error();
      for (let i = 1; i <= doc.numPages; i++) {
        const page = await doc.getPage(i);
        const { width, height } = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: 2000 / Math.max(width, height) });
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        await page.render({ canvas, viewport }).promise;
        await append();
      }
    } finally { await task.destroy(); }
  } else {
    if (!["image/png", "image/jpeg"].includes(file.type)) throw Error();
    const photo = await createImageBitmap(file);
    const scale = Math.min(1, 2200 / Math.max(photo.width, photo.height));
    canvas.width = photo.width * scale;
    canvas.height = photo.height * scale;
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(photo, 0, 0, canvas.width, canvas.height);
    photo.close();
    await append();
  }
  return data;
}
