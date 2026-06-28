import { getCronSecret } from "@/lib/config";

export function isAuthorizedCronRequest(request: Request): boolean {
  const secret = getCronSecret();
  if (!secret) return false;

  const authHeader = request.headers.get("authorization")?.trim();
  if (authHeader === `Bearer ${secret}`) return true;

  const cronSecret = request.headers.get("x-cron-secret")?.trim();
  return cronSecret === secret;
}
