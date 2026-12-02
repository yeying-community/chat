import md5 from "spark-md5";
import { NextRequest, NextResponse } from "next/server";
import { getServerSideConfig } from "@/app/config/server";

export const dynamic = "force-dynamic";

async function handle(req: NextRequest) {
  const serverConfig = getServerSideConfig();
  const accountId = serverConfig.cloudflareAccountId?.trim();
  const namespaceId = serverConfig.cloudflareKVNamespaceId?.trim();
  const apiKey = serverConfig.cloudflareKVApiKey?.trim();
  if (!accountId || !namespaceId || !apiKey) {
    return NextResponse.json(
      { error: true, msg: "Cloudflare KV is not configured" },
      { status: 503 },
    );
  }

  const storeUrl = () =>
    `https://api.cloudflare.com/client/v4/accounts/${accountId}/storage/kv/namespaces/${namespaceId}`;
  const storeHeaders = () => ({
    Authorization: `Bearer ${apiKey}`,
  });
  if (req.method === "POST") {
    const clonedBody = await req.text();
    const hashedCode = md5.hash(clonedBody).trim();
    const body: {
      key: string;
      value: string;
      expiration_ttl?: number;
    } = {
      key: hashedCode,
      value: clonedBody,
    };
    try {
      const ttl = parseInt(serverConfig.cloudflareKVTTL as string);
      if (ttl > 60) {
        body["expiration_ttl"] = ttl;
      }
    } catch (e) {
      console.error(e);
    }
    const res = await fetch(`${storeUrl()}/bulk`, {
      headers: {
        ...storeHeaders(),
        "Content-Type": "application/json",
      },
      method: "PUT",
      body: JSON.stringify([body]),
    });
    const result = await res.json();
    console.log("save data", result);
    if (result?.success) {
      return NextResponse.json(
        { code: 0, id: hashedCode, result },
        { status: res.status },
      );
    }
    return NextResponse.json(
      { error: true, msg: "Save data error" },
      { status: 400 },
    );
  }
  if (req.method === "GET") {
    const id = req?.nextUrl?.searchParams?.get("id");
    if (!id) {
      return NextResponse.json(
        { error: true, msg: "Artifact id is required" },
        { status: 400 },
      );
    }
    const res = await fetch(`${storeUrl()}/values/${encodeURIComponent(id)}`, {
      headers: storeHeaders(),
      method: "GET",
    });
    return new Response(res.body, {
      status: res.status,
      statusText: res.statusText,
      headers: res.headers,
    });
  }
  return NextResponse.json(
    { error: true, msg: "Invalid request" },
    { status: 400 },
  );
}

export const POST = handle;
export const GET = handle;

export const runtime = "nodejs";
