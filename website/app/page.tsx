import { Home } from "@/components/home";
import { getAccount } from "@/lib/session";
export default async function Page() {
  const account = await getAccount();
  return <Home canManageBilling={!account || account.role === "admin"} member={!!account} />;
}
