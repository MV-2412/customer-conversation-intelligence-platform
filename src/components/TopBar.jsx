import gallaboxLogo from "../assets/gallabox-logo.png";

export default function TopBar({ onBack, onReset }) {
  return (
    <div className="topbar">
      <img src={gallaboxLogo} alt="Gallabox" className="topbar-logo" />

      {onBack && (
        <button className="topbar-back" onClick={onBack}>
          <svg viewBox="0 0 12 12" fill="none" width="10" height="10">
            <path d="M7.5 2.5L3 6l4.5 3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
          Insights Console
        </button>
      )}

      <div style={{ flex: 1 }} />

      {onReset && (
        <button className="topbar-reset" onClick={onReset}>↺ Re-process Data</button>
      )}
    </div>
  );
}
