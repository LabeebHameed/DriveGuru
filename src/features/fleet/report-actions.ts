"use server";

import { eq, and, ne } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireRole } from "@/server/auth/session";
import { vehicles, reports } from "@/db/schema";
import { getDb } from "@/db/client";
import { decide } from "./reports";

export async function submitReport(_:string, data:FormData) {
  const {sub} = await requireRole("instructor");
  const vehicle = String(data.get("vehicle"));
  const kind = String(data.get("kind"));
  const note = String(data.get("note") ?? "").trim();
  const price = String(data.get("amount") ?? "");
  const amount = Math.round(Number(price)*100);
  const file = data.get("receipt");
  const attachment = file instanceof File && file.size>0;
  const remarks = kind==="Vehicle remarks";
  if (!z.uuid().safeParse(vehicle).success || !["Fuel expense","Maintenance expense","Vehicle remarks"].includes(kind)) return "Invalid report.";
  if ((remarks && !note) || note.length>1500) return "Enter remarks up to 1,500 characters.";
  if (!remarks && !attachment) return "Attach a bill.";
  if ((attachment || price) && (!/^\d{1,7}(\.\d{1,2})?$/.test(price) || amount<1)) return "Enter a positive bill amount in rupees.";
  if (amount && !attachment) return "Attach the bill for this amount.";
  let receipt = null, mime = null;
  if (attachment) {
    if (file.size>5242880) return "Choose a bill under 5 MB.";
    const bytes = Buffer.from(await file.arrayBuffer());
    const magic = bytes.subarray(0,8).toString("hex");
    mime = magic.startsWith("ffd8ff") ? "image/jpeg" : magic==="89504e470d0a1a0a" ? "image/png" :
      magic.startsWith("255044462d") ? "application/pdf" : null;
    if (!mime) return "Choose a JPG, PNG or PDF bill.";
    receipt = bytes.toString("base64");
  }
  const db = await getDb();
  const [car] = await db.select({id:vehicles.id}).from(vehicles).where(and(eq(vehicles.id,vehicle),ne(vehicles.status,"retired")));
  if (!car) return "Vehicle unavailable.";
  await db.insert(reports).values({vehicle,kind,note,author:sub,amount:amount||null,receipt,mime,
    bill:receipt?"Pending":null,repair:data.get("repair")==="on"?"Pending":null});
  revalidatePath("/admin");
  redirect("/instructor/vehicle?id="+vehicle+"&sent=1");
}

export async function review(_:string,data:FormData) {
  await requireRole("admin");
  const field = data.get("field");
  if (field!=="bill" && field!=="repair") return "Invalid review.";
  const result = await decide(String(data.get("id")),field,data.get("decision")==="approve");
  revalidatePath("/admin");
  revalidatePath("/instructor","layout");
  return result;
}

export async function paperwork(data:FormData) {
  await requireRole("admin");
  const date = (key:string)=>z.iso.date().nullable().parse(data.get(key)||null);
  await (await getDb()).update(vehicles).set({registrationUntil:date("registration"),insuranceUntil:date("insurance"),
    pollutionUntil:date("pollution")}).where(eq(vehicles.id,String(data.get("id"))));
  revalidatePath("/admin");
  revalidatePath("/instructor/vehicle");
}
