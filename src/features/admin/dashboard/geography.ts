export type Point = { x: number; y: number };
export const school = { x: 0, y: 0 };
export const unitsPerKm = 30;
export const radius = 10 * unitsPerKm;
export const overview = { ...school, zoom: 1 };
export const localRoadWidth = 20;

// A shared street grid keeps the route, vehicles and telemetry in one coordinate system.
function junction(column: number, row: number): Point {
  const east = column * 108 + 19 * Math.sin(column * 2) + 24 * Math.sin(row * 0.8 + column);
  const south = row * 93 + 14 * Math.sin(row * 3.5) + 25 * Math.sin(column * .8 + row);
  return { x: east * .92 - south * .39, y: south * .92 + east * .39 };
}

function mix(a: Point, b: Point, t: number): Point {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

export function street(column: number, row: number, vertical = false, reverse = false): [Point, Point] {
  const a = junction(column, row);
  const b = junction(column + Number(!vertical), row + Number(vertical));
  return reverse ? [b, a] : [a, b];
}

export function position(path: [Point, Point], progress: number) {
  const [a, b] = path;
  return { ...mix(a, b, progress), angle: Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI };
}

export function paintCity(ctx: CanvasRenderingContext2D, center: Point, width: number, height: number, dark: boolean) {
  ctx.fillStyle = dark ? "#182322" : "#eaf0ed";
  ctx.fillRect(center.x - width / 2, center.y - height / 2, width, height);
  const arterial = new Path2D();
  const avenues = new Path2D();
  const local = new Path2D();
  const alleys = new Path2D();
  const labels: { text: string; point: ReturnType<typeof position> }[] = [];
  const streets = ["Market", "Hill", "Station", "Park", "Canal", "Rose", "Mill", "Lake", "Garden", "South"];
  const range = Math.ceil(Math.hypot(width, height) / 175) + 3;
  const startCol = Math.round((center.x * .92 + center.y * .39) / 108);
  const startRow = Math.round((center.y * .92 - center.x * .39) / 93);

  for (let i = startCol - range; i <= startCol + range; i++) {
    for (let j = startRow - range; j <= startRow + range; j++) {
      const a = junction(i, j);
      if (Math.abs(a.x - center.x) > width / 2 + 210 || Math.abs(a.y - center.y) > height / 2 + 210) continue;
      const b = junction(i + 1, j);
      const c = junction(i + 1, j + 1);
      const d = junction(i, j + 1);
      let seed = (Math.imul(i, 295073) ^ Math.imul(j, 47053)) >>> 0;
      function random() {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return seed / 4294967296;
      }

      const at = (u: number, v: number) => mix(mix(a, b, u), mix(d, c, u), v);
      function line(path: Path2D, from: Point, to: Point) {
        path.moveTo(from.x, from.y);
        path.lineTo(to.x, to.y);
      }
      function building(x: number, y: number, w: number, h: number) {
        const corners = [at(x, y), at(x + w, y), at(x + w, y + h), at(x, y + h)];
        ctx.beginPath();
        for (const p of corners) ctx.lineTo(p.x, p.y);
        ctx.closePath();
        const shade = Math.floor(random() * 9) + (dark ? 30 : 211);
        ctx.fillStyle = `rgb(${shade} ${shade + 8} ${shade + 6})`;
        ctx.fill();
        ctx.lineWidth = .72;
        ctx.strokeStyle = dark ? "#172323" : "#d1dbd6";
        ctx.stroke();
      }

      const mainRow = (j + 1) % 5 === 0;
      const mainCol = (i - 2) % 6 === 0;
      line(mainRow ? arterial : j % 3 === 0 ? avenues : local, a, b);
      line(mainCol ? arterial : i % 3 === 0 ? avenues : local, a, d);
      if (mainRow && i % 4 === 0) labels.push({ text: streets[Math.abs(j) % 10] + " Road", point: position([a,b], .5) });
      if (mainCol && j % 4 === 1) labels.push({ text: streets[Math.abs(i) % 10] + " Street", point: position([a,d], .5) });

      const rows = 2 + Math.floor(random() * 3);
      const columns = 2 + Math.floor(random() * 4);
      if (random() < .06) {
        building(.09, .1, .81, .78);
        building(.26, .25, .47, .51);
        continue;
      }
      const lane = random() > .5;
      if (lane) line(alleys, at(.5, 0), at(.5, random() > .6 ? .68 : 1));
      else line(alleys, at(0, .5), at(1, .5));
      for (let k = 0; k < columns; k++) {
        for (let l = 0; l < rows; l++) {
          if (random() < .12) continue;
          const x = .05 + k * .9 / columns;
          const y = .05 + l * .9 / rows;
          const w = (.61 + random() * .28) / columns;
          const h = (.56 + random() * .33) / rows;
          building(x, y, w, h);
          if (random() < .38) building(x + w * .54, y + h * .47, w * .44, h * .55);
        }
      }
    }
  }

  ctx.lineJoin = ctx.lineCap = "round";
  function stroke(path: Path2D, size: number, color: string) {
    ctx.strokeStyle = color;
    ctx.lineWidth = size;
    ctx.stroke(path);
  }
  stroke(alleys, 4, dark ? "#334742" : "#fafcfb");
  for (const [path, size] of [[local, localRoadWidth], [avenues, 25], [arterial, 32]] as const) {
    stroke(path, size + 2.5, dark ? "#22352f" : "#c5d2cc");
    stroke(path, size, dark ? (size === 32 ? "#506561" : "#425552") : "#ffffff");
  }
  ctx.setLineDash([5, 6]);
  stroke(arterial, 1.2, dark ? "#81938c" : "#b4c4bb");
  ctx.setLineDash([]);
  ctx.font = "500 8px sans-serif";
  ctx.textAlign = "center";
  ctx.fillStyle = dark ? "#b0c2b8" : "#506660";
  for (const { text, point } of labels) {
    ctx.save();
    ctx.translate(point.x, point.y);
    ctx.rotate((point.angle > 90 ? point.angle - 180 : point.angle) * Math.PI / 180);
    ctx.fillText(text, 0, 2.7);
    ctx.restore();
  }
}
