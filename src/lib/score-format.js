// A missing score is not zero. Number(null) is 0, and a reference label has no probability.

export function formatScore(value) {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

export function formatScoreText(value) {
  const number = formatScore(value);
  return number === null ? "—" : number.toFixed(2);
}

export function formatSignedScore(value) {
  const number = formatScore(value);
  if (number === null) return "—";
  return `${number > 0 ? "+" : ""}${number.toFixed(2)}`;
}

export function isReferenceReport(report) {
  return report?.inference_mode === "reference_demo"
    || String(report?.model_version || "").includes("dataset-annotation");
}
