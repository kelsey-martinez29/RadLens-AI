import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { formatScore, formatScoreText, isReferenceReport } from "@/lib/score-format.js";

describe("score formatting", () => {
  it("keeps a real zero and does not turn a missing score into 0.00", () => {
    assert.equal(formatScore(0), 0);
    assert.equal(formatScoreText(0), "0.00");
    assert.equal(formatScore(null), null);
    assert.equal(formatScore(undefined), null);
    assert.equal(formatScore(""), null);
    assert.equal(formatScoreText(null), "—");
  });

  it("recognises a dataset-annotation report", () => {
    assert.equal(isReferenceReport({ inference_mode: "reference_demo" }), true);
    assert.equal(isReferenceReport({ model_version: "NIH ChestX-ray14 reference labels dataset-annotation" }), true);
    assert.equal(isReferenceReport({ model_version: "cxr-net 1", inference_mode: "external" }), false);
  });
});
