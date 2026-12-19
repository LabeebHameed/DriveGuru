import Image, { type StaticImageData } from "next/image";
import hatchbackArt from "../../../../public/fleet/training-car.webp";
import sedanArt from "../../../../public/fleet/training-sedan.webp";
import suvArt from "../../../../public/fleet/training-suv.webp";
import { VehiclePortrait } from "../fleet/vehicle-portrait";
import {
  IconClock as Clock3,
  IconSchool as GraduationCap,
  IconMapPin as MapPin,
  IconUser as UserRound,
  IconAlertTriangle as TriangleAlert,
  IconX as X
} from "@tabler/icons-react";
import { alertFor, lessonDuration, lessonTime, type Reading } from "./fleet";


const vehicleArt: Partial<Record<string, StaticImageData>> = {
  Sedan: sedanArt,
  SUV: suvArt,
};

export function Car({ type }: { type: Reading["type"] }) {
  const artwork = vehicleArt[type] ?? hatchbackArt;
  return <Image src={artwork} alt="" unoptimized className="fleet-vehicle-art" />;
}

const initials = (name: string) => name.split(" ").map(part => part[0]).join("");

export function Instruments({ vehicle, onClose }: { vehicle: Reading; onClose: () => void }) {
  const { id, plate, model, status, instructor, student, lesson, minutes, location, distance } = vehicle;
  const warning = alertFor(vehicle);
  const offline = status === "Offline";
  return (
    <section className="fleet-card" aria-label="Vehicle details">
      <header>
        <div className="fleet-portrait"><VehiclePortrait type={vehicle.type} /></div>
        <div>
          <h2>{id} <span className={status === "Active" ? "fleet-active" : ""}>{status}</span></h2>
          <p>{plate} · {model}</p>
        </div>
        <button aria-label="Close details" onClick={onClose}><X size={16} /></button>
      </header>
      {lesson && (
        <div className="fleet-session">
          <p>Current lesson</p>
          <h3>{lesson}</h3>
          <div className="fleet-timing">
            <Clock3 size={15} aria-hidden />
            <strong>{lessonTime(minutes)}</strong>
            <span>{lessonDuration} min session</span>
          </div>
          <progress aria-label="Lesson time elapsed" max={lessonDuration}
            value={lessonDuration - Math.max(0, minutes)} />
        </div>
      )}
      <dl className="fleet-people" data-pair={!!student}>
        {student && <div>
          <dt><GraduationCap size={17} aria-hidden />Learner</dt>
          <dd><span aria-hidden>{initials(student)}</span>{student}</dd>
        </div>}
        {instructor && <div>
          <dt><UserRound size={16} aria-hidden />Instructor</dt>
          <dd><span aria-hidden>{initials(instructor)}</span>{instructor}</dd>
        </div>}
        {!lesson && <div><dt>Lesson</dt><dd>{offline ? "Unknown" : "No active lesson"}</dd></div>}
        <div>
          <dt><MapPin size={16} aria-hidden />{offline ? "Last seen" : "Location"}</dt>
          <dd>{location}<small>{distance.toFixed(1)} km from school</small></dd>
        </div>
      </dl>
      {warning && <div className="fleet-alert"><TriangleAlert size={16} aria-hidden />{warning}</div>}
    </section>
  );
}

const directions = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];

export function Compass({ angle }: { angle: number }) {
  const heading = ((Math.round(angle + 90) % 360) + 360) % 360;
  const direction = directions[Math.round(heading / 45) % 8];
  return (
    <svg viewBox="-60 -60 120 120" className="fleet-compass" role="img"
      aria-label={`Vehicle heading ${direction}, ${heading} degrees`}>
      <circle r="58.5" className="fleet-compass-bezel" />
      <circle r="53" className="fleet-compass-ring" />
      <circle r="28" className="fleet-compass-center" />
      {Array.from({ length: 36 }, (_, index) => (
        <path key={index} transform={`rotate(${index * 10})`}
          d={index % 9 === 0 ? "M0 -51v5" : "M0 -51v2"}
          className="fleet-compass-tick" data-cardinal={index % 9 === 0} />
      ))}
      {["N", "E", "S", "W"].map((label, index) => (
        <text key={label} x={[0, 39, 0, -39][index]} y={[-39, 0, 39, 0][index]}
          className="fleet-compass-cardinal" data-north={index === 0}>{label}</text>
      ))}
      <path transform={`rotate(${heading})`} d="M0 -56L-4.5 -46L0 -48L4.5 -46Z"
        className="fleet-compass-pointer" />
      <text y="-7" className="fleet-compass-heading">{direction}</text>
      <text y="11" className="fleet-compass-degrees">{heading}°</text>
    </svg>
  );
}
