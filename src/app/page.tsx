import { getSessionUser } from "@/lib/auth";
import { loadWorkspaceData } from "@/lib/workspace-data";
import { LoginView } from "@/components/LoginView";
import { PremCastApp } from "@/components/PremCastApp";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await getSessionUser();

  if (!user) {
    return <LoginView />;
  }

  const workspaceData = await loadWorkspaceData(user);
  return <PremCastApp initialData={workspaceData} />;
}
