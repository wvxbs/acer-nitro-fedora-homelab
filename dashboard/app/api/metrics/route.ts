import { NextResponse } from "next/server";

export async function GET() {
  const url = process.env.HOST_METRICS_URL;
  const token = process.env.HOST_METRICS_TOKEN;

  if (!url || !token) {
    return NextResponse.json(
      { error: "Metrics API not configured" },
      { status: 503 },
    );
  }

  try {
    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
    });

    if (!response.ok) {
      return NextResponse.json(
        { error: "Host metrics unavailable" },
        { status: 502 },
      );
    }

    return NextResponse.json(await response.json(), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    return NextResponse.json(
      { error: "Host metrics unavailable" },
      { status: 502 },
    );
  }
}