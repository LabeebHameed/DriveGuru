"use server";

import { revalidatePath } from "next/cache";
import { getSession } from "@/server/auth/session";
import { operate, type Command } from "./store";

export async function run(action:Command,id:string,since?:string,lesson?:string) {
  const session = await getSession();
  if (!session) return "Sign in again.";
  try {
    const error = await operate(session.role,session.sub,action,id,since,lesson);
    if (!error) revalidatePath("/"+session.role);
    return error;
  } catch {
    return "Could not update vehicle. Refresh to check the latest assignment.";
  }
}
