import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { resolveStudyModality } from "@/lib/modalities.js";

describe("resolveStudyModality", () => {
  it("routes chest radiograph aliases to the X-ray model", () => {
    for (const modality of ["X-ray", "X-RAY", "XR", "CR"]) {
      const { model, reason } = resolveStudyModality({ modality });
      assert.equal(reason, null);
      assert.equal(model.key, "chest_xray");
      assert.equal(model.secret_prefix, "RADLENS_XRAY");
    }
  });

  it("routes chest CT to the CT model", () => {
    const { model, reason } = resolveStudyModality({ modality: "CT" });
    assert.equal(reason, null);
    assert.equal(model.key, "chest_ct");
    assert.equal(model.secret_prefix, "RADLENS_CT");
    assert.equal(model.fallback_secret_prefix, "RADLENS_INFERENCE");
  });

  it("refuses MRI because no model is registered", () => {
    const { model, reason } = resolveStudyModality({ modality: "MRI" });
    assert.equal(model, null);
    assert.match(reason, /not available yet/);
  });

  it("refuses PET/CT because no model is registered", () => {
    const { model, reason } = resolveStudyModality({ modality: "PET/CT" });
    assert.equal(model, null);
    assert.match(reason, /No imaging model is registered/);
  });

  it("names an unspecified modality in the refusal", () => {
    const { model, reason } = resolveStudyModality({ modality: "" });
    assert.equal(model, null);
    assert.match(reason, /unspecified/);
  });
});
