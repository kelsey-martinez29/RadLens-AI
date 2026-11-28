import { createFileRoute } from "@tanstack/react-router";
import { base44 } from "@/api/base44Client";
import PageHeader from "@/components/common/PageHeader";
import StatusPill from "@/components/common/StatusPill";
import AiDisclaimer from "@/components/common/AiDisclaimer";
import PatientReportsGroup from "@/components/reports/PatientReportsGroup";
import useRecords from "@/hooks/useRecords";

export const Route = createFileRoute("/_authed/reports/")({
  head: () => ({ meta: [{ title: "Saved Reports · RadLens AI" }] }),
  component: ReportsPage,
});

function ReportsPage() {
  const { data, loading } = useRecords(async () => {
    const [reports, patients] = await Promise.all([
      base44.entities.Report.list("-created_date"),
      base44.entities.Patient.list("-created_date"),
    ]);
    return { reports, patients };
  }, []);

  const reports = data?.reports || [];
  const patients = data?.patients || [];
  const awaiting = reports.filter((r) => r.status === "awaiting_validation");

  // One group per patient, newest report first inside each group.
  const groups = patients
    .map((patient) => ({ patient, reports: reports.filter((r) => r.patient_id === patient.id) }))
    .filter((g) => g.reports.length > 0);
  const unassigned = reports.filter((r) => !patients.some((p) => p.id === r.patient_id));
  if (unassigned.length > 0) groups.push({ patient: null, reports: unassigned });

  return (
    <div className="ol-page">
      <PageHeader
        eyebrow="Structured reporting"
        title="Saved reports"
        sub="Every generated report is saved to its patient. Drafted from verified analysis output — each one requires radiologist validation."
        actions={<StatusPill tone={awaiting.length ? "warn" : "live"} dot={awaiting.length > 0}>{awaiting.length} awaiting validation</StatusPill>}
      />

      <AiDisclaimer />

      <div style={{ marginTop: 16, display: "grid", gap: 12 }}>
        {loading && <p style={{ fontSize: 12.5, color: "var(--as1-text-2)" }}>Loading reports…</p>}
        {!loading && groups.length === 0 && (
          <p style={{ fontSize: 12.5, color: "var(--as1-text-2)" }}>No saved reports yet — run an analysis to generate one.</p>
        )}
        {groups.map((group) => (
          <PatientReportsGroup
            key={group.patient?.id || "unassigned"}
            patient={group.patient}
            reports={group.reports}
          />
        ))}
      </div>
    </div>
  );
}