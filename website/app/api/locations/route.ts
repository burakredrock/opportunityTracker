import { NextResponse } from "next/server";
import { searchLocations, locationTree } from "@/lib/location-store";
export const dynamic="force-dynamic";
export async function GET(request:Request){
 try{return NextResponse.json({locations:await (new URL(request.url).searchParams.get("tree")==="1"?locationTree():searchLocations(new URL(request.url).searchParams.get("q")||""))},{headers:{"Cache-Control":"no-store"}})}
 catch{return NextResponse.json({error:"Location list unavailable."},{status:503})}
}
