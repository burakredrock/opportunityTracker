import { NextResponse } from "next/server";
import { searchLocations } from "@/lib/location-store";
export const dynamic="force-dynamic";
export async function GET(request:Request){
 try{return NextResponse.json({locations:await searchLocations(new URL(request.url).searchParams.get("q")||"")},{headers:{"Cache-Control":"no-store"}})}
 catch{return NextResponse.json({error:"Location list unavailable."},{status:503})}
}
