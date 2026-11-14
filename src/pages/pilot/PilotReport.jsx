import PilotShell from "../../components/layout/PilotShell";
import PageHeader from "../../components/ui/PageHeader";
import StaffSelfSummary from "../../components/profile/StaffSelfSummary";

export default function PilotReport() {
  return (
    <PilotShell>
      <PageHeader
        title="My Report"
        subtitle="Your attendance, time records, and summary data."
      />
      <StaffSelfSummary />
    </PilotShell>
  );
}