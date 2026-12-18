import { NextResponse } from "next/server";
import { answer, HistoryItem } from "@/lib/assistant/engine";

// Asisten berjalan tanpa API key: data internal POLITRACK + Wikipedia.
export async function POST(req: Request) {
  try {
    const { message, history } = await req.json();

    if (!message || typeof message !== "string") {
      return NextResponse.json({ error: "Pertanyaan wajib diisi." }, { status: 400 });
    }

    const safeHistory: HistoryItem[] = Array.isArray(history)
      ? history
          .filter(
            (h): h is HistoryItem =>
              (h?.role === "user" || h?.role === "assistant") && typeof h?.content === "string",
          )
          .slice(-6)
      : [];

    const reply = await answer(message.slice(0, 500), safeHistory);
    return NextResponse.json(reply);
  } catch (error) {
    console.error("Assistant error:", error);
    return NextResponse.json(
      { error: "Asisten sedang tidak bisa menjawab. Coba lagi sebentar." },
      { status: 500 },
    );
  }
}
