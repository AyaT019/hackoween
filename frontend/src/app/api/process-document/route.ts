import { NextRequest, NextResponse } from "next/server";

const PIPELINE_API = process.env.NEXT_PUBLIC_PIPELINE_API_URL ?? "http://localhost:3005";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const upstream = await fetch(`${PIPELINE_API}/api/process-document`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await upstream.json();
    return NextResponse.json(data, { status: upstream.status });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "AI pipeline API unavailable";
    return NextResponse.json(
      { error: `AI extraction unavailable (${msg}). Document is still saved and viewable.` },
      { status: 503 }
    );
  }
}
