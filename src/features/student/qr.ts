// QR version 2-L, byte mode, mask 0. One block of 34 data and 10 parity bytes.
function qrPath(token: string) {
  if (!/^DG1:[\w-]{22}$/.test(token)) throw new Error("Expected a DriveGuru vehicle sticker");
  const bits = (n: number, length: number) => n.toString(2).padStart(length, "0");
  const payload = "0100" + bits(token.length, 8)
    + Array.from(token, c => bits(c.charCodeAt(0), 8)).join("") + "0000";
  const bytes = payload.match(/.{8}/g)!.map(byte => parseInt(byte, 2));
  while (bytes.length < 34) bytes.push(236, 17);

  function multiply(a: number, b: number) {
    let result = 0;
    while (b) {
      if (b & 1) result ^= a;
      a = (a << 1) ^ (a & 128 ? 0x11d : 0);
      b >>= 1;
    }
    return result;
  }
  const generator = [216,194,159,111,199,94,95,113,157,193];
  let parity = Array<number>(10).fill(0);
  for (const byte of bytes) {
    const factor = byte ^ parity[0]!;
    parity = generator.map((g,i) => (parity[i+1] ?? 0) ^ multiply(g, factor));
  }
  const stream = bytes.concat(parity).map(b => bits(b,8)).join("");
  const grid = Array.from({length:25}, () => Array<boolean | undefined>(25));
  function set(x: number, y: number, dark: boolean) {
    if (x >= 0 && y >= 0 && x < 25 && y < 25) grid[y]![x] = dark;
  }
  for (let i=0; i<25; i++) {
    set(6,i,i%2===0);
    set(i,6,i%2===0);
  }
  for (const [cx,cy,r] of [[3,3,4],[21,3,4],[3,21,4],[18,18,2]] as const) {
    for (let x=-r; x<=r; x++) for (let y=-r; y<=r; y++) {
      const d = Math.max(Math.abs(x),Math.abs(y));
      set(cx+x,cy+y,r===2 ? d!==1 : d!==2 && d!==4);
    }
  }
  const format = (i: number) => Boolean(0x77c4 & (1<<i));
  for (let i=0; i<15; i++) {
    if (i<8) set(8,i<6 ? i : i+1,format(i));
    else set(i===8 ? 7 : 14-i,8,format(i));
    if (i<8) set(24-i,8,format(i));
    else set(8,10+i,format(i));
  }
  set(8,17,true);
  let cursor = 0;
  let upwards = true;
  for (let right=24; right>0; right-=2) {
    if (right===6) right--;
    for (let line=0; line<25; line++) {
      const y = upwards ? 24-line : line;
      for (const x of [right,right-1]) {
        if (grid[y]![x] === undefined) set(x,y,(stream[cursor++]==="1") !== ((x+y)%2===0));
      }
    }
    upwards = !upwards;
  }
  const path = grid.map((row,y) => row.map((dark,x) => dark ? `M${x} ${y}h1v1h-1z` : "").join("")).join("");
  return path;
}

function escapeText(value: string) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

export function stickerImage(code: string, model: string, registration: string) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="520" viewBox="0 0 400 520">
    <rect width="400" height="520" fill="white"/>
    <rect x="4" y="4" width="392" height="512" rx="22" fill="none" stroke="#17603f" stroke-width="5"/>
    <g font-family="sans-serif" text-anchor="middle">
      <text x="200" y="47" font-size="28" font-weight="bold" fill="#17603f">DriveGuru</text>
      <text x="200" y="77" font-size="18">Scan in the student app</text>
      <path transform="translate(75 120) scale(10)" d="${qrPath(code)}"/>
      <text x="200" y="434" font-size="32" font-weight="bold">${escapeText(registration)}</text>
      <text x="200" y="477" font-size="24">${escapeText(model)}</text>
    </g>
  </svg>`;
  return "data:image/svg+xml;base64," + Buffer.from(svg).toString("base64");
}
