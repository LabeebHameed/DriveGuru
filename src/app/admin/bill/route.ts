import { eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { reports } from "@/db/schema";
import { requireRole } from "@/server/auth/session";
import { z } from "zod";

export async function GET(request:Request) {
  await requireRole("admin");
  const id = new URL(request.url).searchParams.get("id");
  if (!id || !z.uuid().safeParse(id).success) return new Response(null,{status:404});
  const [bill] = await (await getDb()).select({file:reports.receipt,type:reports.mime}).from(reports).where(eq(reports.id,id));
  if (!bill?.file || !bill.type) return new Response(null,{status:404});
  return new Response(Buffer.from(bill.file,"base64"),{headers:{
    "Content-Type":bill.type,"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff",
    "Content-Security-Policy":"default-src 'none'; sandbox"
  }});
}
