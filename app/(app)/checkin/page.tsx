import { redirect } from "next/navigation";
import { getProfile } from "../../../lib/repositories/profile.repository";
import { getActiveConvention } from "../../../lib/repositories/convention.repository";
import { isManagement } from "../../../lib/services/authorization.service";
import { CheckInDesk } from "./checkin-desk";

export const dynamic = "force-dynamic";

export default async function CheckInPage() {
  const [profile, convention] = await Promise.all([getProfile(), getActiveConvention()]);
  if (!profile || !isManagement(profile.role)) redirect("/");
  if (!convention) return <p className="text-[#ba1a1a]">No active convention.</p>;

  return <CheckInDesk conventionId={convention.id} />;
}
