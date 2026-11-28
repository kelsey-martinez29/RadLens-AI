export const RESEARCH_LABEL = "AI-Generated Preliminary Research Report — Not for Clinical Use";

export default function AiDisclaimer({ text = RESEARCH_LABEL, style }) {
  return (
    <p className="ol-disclaimer" style={style}>
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 3.5 21 20H3L12 3.5Z" />
        <path d="M12 9.5v5M12 17.4h.01" />
      </svg>
      <span>{text}</span>
    </p>
  );
}