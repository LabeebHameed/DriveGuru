import Image from "next/image";
import scooter from "../../../public/fleet/portrait-scooter.webp";
import hatchback from "../../../public/fleet/portrait-car.webp";
import sedan from "../../../public/fleet/portrait-sedan.webp";
import suv from "../../../public/fleet/portrait-suv.webp";

export function VehiclePortrait({ type, name = "" }: { type: string; name?: string }) {
  if (type === "two_wheeler") return <Image src={scooter} alt="" loading="eager" unoptimized />;

  const isSedan = type === "Sedan" || /\b(dzire|amaze|city|sedan|verna|virtus|slavia|ciaz|aura|tigor)\b/i.test(name);
  const isSuv = type === "SUV" || /\b(venue|nexon|creta|brezza|sonet|seltos|punch|suv)\b/i.test(name);
  const portrait = isSedan ? sedan : isSuv ? suv : hatchback;

  return <Image src={portrait} alt="" loading="eager" unoptimized />;
}
