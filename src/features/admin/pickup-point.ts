import { z } from "zod";
import { serviceAreaError } from "@/server/geo/service-area";
import type { LatLng } from "@/server/geo/school";
import { checkbox } from "./students/form-data";

const optCoord = (min: number, max: number) =>
  z.preprocess((v) => (v === undefined || v === "" ? undefined : Number(v)), z.number("Enter a valid coordinate").min(min).max(max).optional());

/** Form fields posted by <PointPicker>: the pin and the "Allow outside service area" tick. */
export const pickupPointFields = {
  pickupLat: optCoord(-90, 90),
  pickupLng: optCoord(-180, 180),
  outsideAreaOverride: checkbox,
};

type PickupInput = { pickupLat?: number; pickupLng?: number; outsideAreaOverride: boolean };

/** `superRefine` for any schema using `pickupPointFields`: a pin needs both coordinates and, unless overridden, must be inside the service area. */
export function checkPickupPoint(v: PickupInput, ctx: z.RefinementCtx) {
  if ((v.pickupLat === undefined) !== (v.pickupLng === undefined)) {
    ctx.addIssue({ code: "custom", message: "Pick the pickup point on the map again (latitude or longitude is missing)." });
    return;
  }
  const error = serviceAreaError(pickupPointOf(v), v.outsideAreaOverride);
  if (error) ctx.addIssue({ code: "custom", message: error });
}

export const pickupPointOf = (v: { pickupLat?: number; pickupLng?: number }): LatLng | null =>
  v.pickupLat !== undefined && v.pickupLng !== undefined ? { lat: v.pickupLat, lng: v.pickupLng } : null;
