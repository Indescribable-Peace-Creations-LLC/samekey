"use client";

export default function ExportPage() {
  return (
    <main id="main-content" className="hero" tabIndex={-1}>
      <h1>Export</h1>
      <p>Export everything anytime. Download keys and activations as JSON or CSV.</p>
      <div className="actions">
        <a className="btn" href="/api/app/export?format=json">
          Download JSON
        </a>
        <a className="btn secondary" href="/api/app/export?format=keys-csv">
          Download keys CSV
        </a>
        <a className="btn secondary" href="/api/app/export?format=instances-csv">
          Download activations CSV
        </a>
      </div>
    </main>
  );
}
