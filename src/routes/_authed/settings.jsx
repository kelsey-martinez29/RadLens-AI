import { createFileRoute } from "@tanstack/react-router";
import PageHeader from "@/components/common/PageHeader";
import StatusPill from "@/components/common/StatusPill";
import { getInferenceStatus } from "@/lib/server-fns";
import { useAuth } from "@/lib/AuthContext";
import useRecords from "@/hooks/useRecords";

export const Route = createFileRoute("/_authed/settings")({
  head: () => ({ meta: [{ title: "Settings · RadLens AI" }] }),
  component: SettingsPage,
});

function Row({ label, value, tone, detail }) {
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "baseline", padding: "10px 0", borderTop: "1px solid var(--as1-hairline)" }}>
      <span className="ol-mono" style={{ fontSize: 10.5, color: "var(--as1-text-muted)", width: 150, letterSpacing: "0.06em", textTransform: "uppercase" }}>{label}</span>
      <span style={{ flex: "1 1 200px", fontSize: 12.5, color: "var(--as1-text)", wordBreak: "break-word" }}>{value}</span>
      {tone && <StatusPill tone={tone}>{detail}</StatusPill>}
    </div>
  );
}

function SettingsPage() {
  const { user } = useAuth();
  const { data, loading } = useRecords(async () => {
    const inference = await getInferenceStatus().catch(() => null);
    return { inference };
  }, []);
  const inference = data?.inference;

  return (
    <div className="ol-page">
      <PageHeader
        eyebrow="Configuration"
        title="Settings"
        sub="Integration points for imaging storage, visualisation and inference. Nothing here is simulated — each status reflects whether a real endpoint is configured."
      />

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 16, alignItems: "start" }}>
        <div className="ol-card">
          <div className="ol-card-head">
            <p className="ol-h2">Imaging AI inference router</p>
            <StatusPill tone={inference?.configured ? "live" : "warn"} dot>
              {inference?.configured ? "connected" : "not configured"}
            </StatusPill>
          </div>
          <div className="ol-card-body">
            {loading ? (
              <p style={{ fontSize: 12.5, color: "var(--as1-text-2)" }}>Reading the routing table…</p>
            ) : (
              <>
                {(inference?.models || []).map((model) => (
                  <Row
                    key={model.key}
                    label={model.label}
                    value={
                      !model.enabled
                        ? `No model registered — ${model.task_label}`
                        : model.configured
                          ? `${model.task} → ${model.endpoint_host}${model.model_name ? ` · ${model.model_name}` : ""}`
                          : `Idle — set ${model.secret_prefix}_URL to route ${model.label} studies`
                    }
                    tone={!model.enabled ? "muted" : model.configured ? "live" : "warn"}
                    detail={!model.enabled ? "planned" : model.configured ? (model.key_present ? "key set" : "no key · optional") : "not connected"}
                  />
                ))}
                <Row label="Output contract" value="POST {endpoint}/infer → { model, findings[] | lesions[] }" />
                <p style={{ fontSize: 11.5, color: "var(--as1-text-2)", marginTop: 12, lineHeight: 1.6 }}>
                  Each scan type routes to its own model before anything leaves the server, and each is independent:
                  with only RADLENS_XRAY_URL set, chest X-ray studies are analysed normally and a chest CT study
                  reports “CT inference not configured” until RADLENS_CT_URL is added. MRI is catalogued but has no
                  model, so MRI runs stop with a clear error rather than producing findings. An API key is optional —
                  set RADLENS_*_KEY only if that service requires one. A secret still named ONCOLENS_* is read when
                  the matching RADLENS_* name is empty. Endpoints and keys stay in workspace secrets and are read
                  by the server only. NIH ChestX-ray14 samples can record the dataset’s own labels with no URL set.
                </p>
              </>
            )}
          </div>
        </div>

        <div className="ol-card">
          <div className="ol-card-head">
            <p className="ol-h2">Imaging storage &amp; viewer</p>
            <StatusPill tone={inference?.dicomweb_host ? "live" : "muted"}>
              {inference?.dicomweb_host ? "DICOMweb set" : "not configured"}
            </StatusPill>
          </div>
          <div className="ol-card-body">
            <Row label="DICOMweb host" value={inference?.dicomweb_host || "— set RADLENS_DICOMWEB_URL"} />
            <Row label="OHIF host" value={inference?.ohif_host || "— set RADLENS_OHIF_URL"} />
            <Row label="In-app pixel data" value="Private storage · DICOM not decoded in the browser" />
            <p style={{ fontSize: 11.5, color: "var(--as1-text-2)", marginTop: 12, lineHeight: 1.6 }}>
              Uploaded DICOM files are kept in private storage. The viewer renders reference phantoms and any DICOMweb
              source you connect; it does not pretend to decode diagnostic DICOM in the browser.
            </p>
          </div>
        </div>

        <div className="ol-card">
          <div className="ol-card-head"><p className="ol-h2">Safety &amp; research limitations</p></div>
          <div className="ol-card-body" style={{ display: "grid", gap: 10, fontSize: 12, color: "var(--as1-text-2)", lineHeight: 1.6 }}>
            <p style={{ margin: 0 }}>Research prototype — not a medical device. No FDA clearance and no claim of HIPAA compliance.</p>
            <p style={{ margin: 0 }}>Synthetic and de-identified data only. Measurements from reference annotations are labelled as such.</p>
            <p style={{ margin: 0 }}>Every finding stores the model or source that produced it; original files are preserved.</p>
            <p style={{ margin: 0 }}>No treatment recommendations are produced. Professional validation is required before any clinical use.</p>
            <p style={{ margin: 0 }}>Model confidence is displayed only when the connected service reports a calibrated score.</p>
          </div>
        </div>

        <div className="ol-card">
          <div className="ol-card-head"><p className="ol-h2">Access</p></div>
          <div className="ol-card-body">
            <Row label="Signed in as" value={user?.full_name || user?.email || "—"} />
            <Row label="Email" value={user?.email || "—"} />
            <Row label="Role" value={user?.role || "user"} />
            <p style={{ fontSize: 11.5, color: "var(--as1-text-muted)", marginTop: 12, lineHeight: 1.6 }}>
              This workspace is invite-only. Every record and analysis run is attributed to the signed-in clinician.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}