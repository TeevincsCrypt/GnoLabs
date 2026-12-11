import { connection } from "next/server";
import { aiConfigured, aiModel, listModels, pickModel } from "@/lib/ai/groq";
import { json } from "@/lib/server/http";

export async function GET() {
  await connection();
  if (!aiConfigured()) return json({ configured: false, models: [] });
  try {
    const models = await listModels();
    return json({ configured: true, model: pickModel(models), models });
  } catch (e) {
    return json({ configured: true, model: aiModel(), models: [], error: (e as Error).message });
  }
}
