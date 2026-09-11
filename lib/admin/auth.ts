// Operator gate for the dry-run command center. Anyone not on VISIBILITY_OPERATOR_USER_IDS,
// signed in or not, gets the same 404 the route would give if it did not exist.
import { getRequestUser, type RequestUser } from "@/lib/auth-server";
import { isOperatorUser } from "@/lib/visibility/v3/alerts-admin";
import { getOperatorUserIds } from "@/lib/visibility/v3/config";

export async function currentOperator(request?: Request): Promise<RequestUser | null> {
  const user = await getRequestUser(request);
  if (!user) return null;
  return isOperatorUser(user.id, new Set(getOperatorUserIds())) ? user : null;
}
