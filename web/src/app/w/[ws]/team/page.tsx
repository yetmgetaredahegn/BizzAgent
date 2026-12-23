import { LIVE } from "@/api/mode";
import { TeamLive } from "@/components/account/team-live";
import { TeamScreen } from "@/components/team/team-screen";

export default function TeamPage() {
  return LIVE ? <TeamLive /> : <TeamScreen />;
}
