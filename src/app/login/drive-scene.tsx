"use client";

import { useState } from "react";

// The route and headlight origins use the artwork's 1536 × 1024 coordinates.
const scenes = [
  {
    name: "City",
    offset: [0, 0],
    image: "/login-city.webp",
    lights: "translate(517 495) rotate(-45)",
    approach: "M0 923 H192 Q239 923 239 874 V811 Q239 775 265 751 L406 615",
    departure: "M535 497 L772 271 Q805 240 770 207 L736 173 Q722 161 722 138 V0",
  },
  {
    name: "Coast",
    offset: [0, 2],
    image: "/login-coast.webp",
    lights: "translate(517 494) rotate(-45)",
    approach: "M0 923 H192 Q239 923 239 874 V810 Q239 777 266 749 L406 615",
    departure: "M535 496 L767 278 Q810 239 767 201 L738 172 Q723 158 723 138 V0",
  },
  {
    name: "Mountain",
    offset: [31, 1],
    image: "/login-mountain.webp",
    lights: "translate(486 495) rotate(-44)",
    approach: "M0 930 H128 Q218 930 230 823 C240 753 277 724 376 616",
    departure: "M502 495 C580 418 690 356 777 284 Q861 213 775 141 Q750 121 750 106 V0",
  },
] as const;

// Align the car in every scene, including its route and headlight overlay.
function alignScene([x, y]: readonly [number, number]) {
  return `translate(${(x / 1536) * 100}%, ${(y / 1024) * 100}%)`;
}

export function DriveScene() {
  const [scene, setScene] = useState<(typeof scenes)[number]>(scenes[0]);

  return (
    <>
      <div className="drive-scene" aria-hidden="true">
        <div className="drive-art">
          {scenes.map(({ name, image, offset }) => (
            <div
              key={name}
              className="drive-layer"
              style={{
                backgroundImage: `url(${image})`,
                transform: alignScene(offset),
              }}
              data-active={name === scene.name}
            />
          ))}
          <svg viewBox="0 0 1536 1024" style={{ transform: alignScene(scene.offset) }}>
            <defs>
              <radialGradient id="headlight" fx="8%">
                <stop stopColor="#fffef0" stopOpacity=".95" />
                <stop offset=".45" stopColor="#fffef0" stopOpacity=".32" />
                <stop offset="1" stopColor="#fffef0" stopOpacity="0" />
              </radialGradient>
            </defs>
            <g className="drive-lights" transform={scene.lights}>
              <ellipse cx="110" cy="-23" rx="130" ry="36" fill="url(#headlight)" />
              <ellipse cx="110" cy="23" rx="130" ry="36" fill="url(#headlight)" />
            </g>
            <path key={scene.name} className="drive-trace approach" d={scene.approach} pathLength="100" />
            <path className="drive-trace departure" d={scene.departure} pathLength="100" />
          </svg>
        </div>
      </div>
      <fieldset className="drive-picker">
        <legend className="sr-only">Driving scenery</legend>
        {scenes.map((option) => (
          <label key={option.name}>
            <input
              className="sr-only"
              type="radio"
              name="scenery"
              value={option.name}
              checked={option.name === scene.name}
              onChange={() => setScene(option)}
            />
            {option.name}
          </label>
        ))}
      </fieldset>
    </>
  );
}
