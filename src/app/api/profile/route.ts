import { createClient } from "@supabase/supabase-js";
import { readProfile } from "@/lib/profile";
import { isSupabaseConfigured } from "@/lib/supabase";

export async function POST(req: Request) {
  const auth = req.headers.get("authorization") ?? "";
  if (!isSupabaseConfigured() || !auth.startsWith("Bearer ")) {
    return Response.json({ error: "Connect an approved auctioneer account first." }, { status: 401 });
  }
  const db = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      global: { headers: { Authorization: auth } },
      auth: { persistSession: false, autoRefreshToken: false },
    },
  );
  const { data: role } = await db.rpc("psl_is_auctioneer");
  if (role !== true) return Response.json({ error: "Auctioneer access required." }, { status: 403 });
  const { name, country } = (await req.json().catch(() => ({}))) ?? {};
  if (typeof name !== "string" || typeof country !== "string" || !/^[a-zA-Z .'-]{2,70}$/.test(name))
    return Response.json(null);
  const slug = name.toLowerCase().replace(/['.]/g, "").trim().replace(/[ -]+/g, "-");
  const profileSource = "https://www.ipl.com/player/" + slug;
  try {
    const res = await fetch(profileSource, {
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(6500),
    });
    if (res.status === 429)
      return Response.json({ error: "Source rate limit. Retry later." }, { status: 429 });
    if (!res.ok) return Response.json(null);
    const profile = readProfile(await res.text(), name, country);
    if (!profile) return Response.json(null);
    const profileCheckedAt = new Date().toISOString();
    const photo = profile.photoUrl ? await downloadPhoto(profile.photoUrl) : null;
    const { data, error } = await db
      .from("psl_profiles")
      .upsert(
        {
          source: profileSource,
          name,
          country,
          checked_at: profileCheckedAt,
          stats: profile.stats ?? null,
          ...photo,
        },
        { onConflict: "source" },
      )
      .select("id")
      .single();
    if (error || !data)
      return Response.json(
        { error: "Profile save failed. Check the database migration." },
        { status: 503 },
      );
    const photoUrl = photo
      ? "/api/profile?id=" + data.id + "&v=" + Date.parse(profileCheckedAt)
      : profile.photoUrl;
    return Response.json({ ...profile, photoUrl, profileSource, profileCheckedAt });
  } catch {
    return Response.json(null);
  }
}

// readProfile accepts only the publisher's player portrait CDN and an exact alt name.
async function downloadPhoto(url: string) {
  try {
    const res = await fetch(url, {
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(3000),
    });
    const mime = res.headers.get("content-type")?.split(";")[0];
    if (
      !res.ok ||
      !mime ||
      !["image/jpeg", "image/png", "image/webp"].includes(mime) ||
      Number(res.headers.get("content-length")) > 1048576
    )
      return null;
    const file = Buffer.from(await res.arrayBuffer());
    if (!file.length || file.length > 1048576) return null;
    return { photo_mime: mime, photo_base64: file.toString("base64") };
  } catch {
    return null;
  }
}

export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get("id");
  if (!isSupabaseConfigured() || !id || !/^[0-9a-f-]{36}$/.test(id))
    return new Response(null, { status: 404 });
  const db = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  );
  const { data } = await db
    .from("psl_profiles")
    .select("photo_mime,photo_base64")
    .eq("id", id)
    .maybeSingle();
  if (!data?.photo_base64 || !data.photo_mime) return new Response(null, { status: 404 });
  return new Response(Buffer.from(data.photo_base64, "base64"), {
    headers: {
      "Content-Type": data.photo_mime,
      "Cache-Control": "public,max-age=3600",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
