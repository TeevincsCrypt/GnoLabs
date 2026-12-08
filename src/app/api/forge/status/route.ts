import { connection } from "next/server";
import { execStatus } from "@/lib/exec/adapter";
import { json } from "@/lib/server/http";

export async function GET() {
  await connection();
  return json({ exec: await execStatus() });
}
