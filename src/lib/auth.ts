import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { sql } from "@/lib/db";
export type User = { id:string; organization_id:string; employee_id:string|null; email:string; role:string; first_name:string; last_name:string; branch_id:string|null };
export function hashPassword(password:string){const salt=randomBytes(16).toString("hex");return "scrypt:"+salt+":"+scryptSync(password,salt,64).toString("hex");}
export function verifyPassword(password:string,stored:string){const [kind,salt,hash]=stored.split(":");if(kind!=="scrypt"||!salt||!hash)return false;const actual=scryptSync(password,salt,64);const expected=Buffer.from(hash,"hex");return actual.length===expected.length&&timingSafeEqual(actual,expected);}
export function hashToken(token:string){return createHash("sha256").update(token).digest("hex");}
export function newToken(){return randomBytes(32).toString("base64url");}
export async function setSession(userAccountId:string){const token=newToken();const expiry=new Date(Date.now()+1000*60*60*24*14);await sql`INSERT INTO app_sessions(user_account_id,token_hash,expires_at) VALUES (${userAccountId},${hashToken(token)},${expiry.toISOString()})`;const jar=await cookies();jar.set("hr_session",token,{httpOnly:true,secure:process.env.NODE_ENV==="production",sameSite:"lax",path:"/",expires:expiry});}
export async function clearSession(){const jar=await cookies();const token=jar.get("hr_session")?.value;if(token)await sql`DELETE FROM app_sessions WHERE token_hash=${hashToken(token)}`;jar.delete("hr_session");}
export async function getUser():Promise<User|null>{const token=(await cookies()).get("hr_session")?.value;if(!token)return null;const rows=await sql`SELECT ua.id,ua.organization_id,ua.employee_id,ua.email,ua.role,e.first_name,e.last_name,e.branch_id FROM app_sessions s JOIN user_accounts ua ON ua.id=s.user_account_id LEFT JOIN employees e ON e.id=ua.employee_id WHERE s.token_hash=${hashToken(token)} AND s.expires_at>now() AND ua.account_status='active' LIMIT 1`;return (rows[0] as User|undefined)??null;}
export function isAdmin(user:User){return ["owner","admin","hr"].includes(user.role);}
