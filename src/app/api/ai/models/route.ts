import { connection } from "next/server";
import { aiConfigured, aiModel, listModels } from "@/lib/ai/groq";
import { json } from "@/lib/server/http";

export async function GET() {
  await connection();
  if (!aiConfigured()) return json({ configured: false, models: [] });
  try {
    return json({ configured: true, model: aiModel(), models: await listModels() });
  } catch (e) {
    return json({ configured: true, model: aiModel(), models: [], error: (e as Error).message });
  }
}
