import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { resetSecrets, setSecret } from "@/lib/env.server.js";
import { getInferenceState, modelConfig, normalizeResult } from "@/lib/inference.server.js";
import { modelByKey } from "@/lib/modalities.js";

const xray = modelByKey("chest_xray");
const ct = modelByKey("chest_ct");

afterEach(() => resetSecrets());

describe("normalizeResult", () => {
  it("keeps classification findings and does not invent a missing probability", () => {
    const result = normalizeResult(xray, { model_name: "Configured model" }, {
      model: { name: "cxr-net", version: "1", task: "chest_xray_classification", modality: "X-ray" },
      findings: [
        { label: "Effusion", probability: 0.42, uncertainty: 0.1 },
        { label: "Nodule", probability: null },
      ],
    });
    assert.equal(result.model_name, "cxr-net");
    assert.equal(result.findings[0].probability, 0.42);
    assert.equal(result.findings[1].probability, null);
    assert.deepEqual(result.lesions, []);
  });

  it("rejects a result for a different task", () => {
    assert.throws(
      () => normalizeResult(xray, {}, { task: "lung_ct_nodule_detection", findings: [] }),
      /routed as "chest_xray_classification"/,
    );
  });

  it("rejects a result that reports a different modality", () => {
    assert.throws(
      () => normalizeResult(xray, {}, {
        model: { task: "chest_xray_classification", modality: "CT" },
        findings: [],
      }),
      /routed to the Chest X-ray model/,
    );
  });

  it("rejects a classification body with no findings array", () => {
    assert.throws(
      () => normalizeResult(xray, {}, { task: "chest_xray_classification" }),
      /findings array/,
    );
  });

  it("rejects an empty body", () => {
    assert.throws(() => normalizeResult(xray, {}, null), /empty body/);
  });

  it("keeps only lesions that include a diameter", () => {
    const result = normalizeResult(ct, { model_name: "ct-net" }, {
      task: "lung_ct_nodule_detection",
      lesions: [
        { label: "Nodule", diameter_mm: 12.2, location: "RUL" },
        { label: "No size" },
      ],
    });
    assert.equal(result.lesions.length, 1);
    assert.equal(result.lesions[0].diameter_mm, 12.2);
    assert.deepEqual(result.findings, []);
  });
});

describe("model secrets", () => {
  beforeEach(() => resetSecrets());

  it("stays unconfigured when no URL is set", () => {
    const config = modelConfig(xray);
    assert.equal(config.configured, false);
    assert.equal(config.endpoint, null);
    assert.equal(config.secret_prefix, "RADLENS_XRAY");
  });

  it("reads ONCOLENS_* when RADLENS_* is unset", () => {
    setSecret("ONCOLENS_XRAY_URL", "https://legacy.example/v1/");
    setSecret("ONCOLENS_XRAY_KEY", "old-key");
    const config = modelConfig(xray);
    assert.equal(config.configured, true);
    assert.equal(config.endpoint, "https://legacy.example/v1");
    assert.equal(config.endpoint_host, "legacy.example");
    assert.equal(config.auth_key, "old-key");
    assert.equal(config.using_legacy_endpoint, false);
  });

  it("prefers RADLENS_* over ONCOLENS_*", () => {
    setSecret("ONCOLENS_XRAY_URL", "https://legacy.example/v1");
    setSecret("RADLENS_XRAY_URL", "https://current.example/infer/");
    assert.equal(modelConfig(xray).endpoint_host, "current.example");
  });

  it("uses the legacy single endpoint for chest CT only", () => {
    setSecret("ONCOLENS_INFERENCE_URL", "https://ct-legacy.example/api");
    assert.equal(modelConfig(ct).configured, true);
    assert.equal(modelConfig(ct).using_legacy_endpoint, true);
    assert.equal(modelConfig(xray).configured, false);
  });

  it("returns viewer hostnames and not the full URL", () => {
    setSecret("RADLENS_DICOMWEB_URL", "https://viewer.example/wado?token=secret-value");
    setSecret("ONCOLENS_OHIF_URL", "https://ohif.example/viewer#token");
    const state = getInferenceState();
    assert.equal(state.dicomweb_host, "viewer.example");
    assert.equal(state.ohif_host, "ohif.example");
    assert.equal(state.dicomweb_url, undefined);
    assert.equal(state.ohif_url, undefined);
    assert.equal(JSON.stringify(state).includes("secret-value"), false);
    assert.equal(JSON.stringify(state).includes("/wado"), false);
  });

  it("does not echo an unparseable viewer secret", () => {
    setSecret("RADLENS_DICOMWEB_URL", "not a url with token=abc");
    const state = getInferenceState();
    assert.equal(state.dicomweb_host, null);
    assert.equal(JSON.stringify(state).includes("token=abc"), false);
  });
});
