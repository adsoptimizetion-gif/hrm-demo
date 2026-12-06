import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
export const runtime="nodejs";
export async function GET(){try{await sql`SELECT 1`;return NextResponse.json({status:"ok",service:"hrm-demo"});}catch{return NextResponse.json({status:"error"}, {status:503});}}
