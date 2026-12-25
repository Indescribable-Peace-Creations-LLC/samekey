"use client";

export default function ExportPage() {
  return (
    <main className="hero">
      <h1>Export</h1>
      <p>Export everything, anytime.</p>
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
