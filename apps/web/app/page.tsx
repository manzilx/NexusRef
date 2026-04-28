import { AppShell } from "../components/app-shell";
import { workspaceSnapshot } from "@nexusref/domain";

export default function HomePage() {
  return <AppShell initialSnapshot={workspaceSnapshot} />;
}
