import { createClient } from "@supabase/supabase-js";
import { baseline, SUPPORT, validateDefaults, type Defaults } from "@/lib/platform";

export const dynamic = "force-dynamic";
const table = "psl_platform_defaults";
const reply = (body:object, status=200)=> Response.json(body,{status,headers:{"Cache-Control":"private, no-store"}});

async function handle(request:Request) {
  const token=request.headers.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL, key=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!token || !url || !key) return reply({error:"Sign in to continue."},401);
  const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false},global:{headers:{Authorization:"Bearer "+token}}});
  const {data:{user},error}=await db.auth.getUser(token);
  if(error || !user?.email_confirmed_at) return reply({error:"Confirm your email and sign in again."},401);
  const {data:role,error:roleError}=await db.rpc("psl_my_role");
  const elevated=user.email?.trim().toLowerCase()===SUPPORT;
  if(roleError || role!=="admin" || (request.method==="PUT" && !elevated)) return reply({error:"Access denied."},403);
  let next:Defaults|undefined;
  if(request.method==="PUT"){
    const body=await request.text();
    if(body.length>3500000) return reply({error:"Photo storage limit reached. Use smaller pictures."},413);
    try {
      const parsed=JSON.parse(body);
      const issue=validateDefaults(parsed);
      if(issue)return reply({error:issue},400);
      next=parsed;
    } catch { return reply({error:"Invalid settings."},400); }
  }
  const result=next?await db.from(table).upsert({id:1,config:next}).select("config").single()
    :await db.from(table).select("config").eq("id",1).maybeSingle();
  if(!result.error){
    const config=result.data?.config || baseline;
    if(validateDefaults(config))return reply({error:"Invalid saved settings."},500);
    return reply({config,elevated,storage:"Supabase"});
  }
  return reply({error:"Could not access Supabase platform settings."},503);

}
export async function GET(request:Request) {
  try {return await handle(request)} catch {return reply({error:"Unable to access platform settings."},503)}
}
export const PUT = GET;
