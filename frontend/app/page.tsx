export default function Home() {
  return (
    <main className="container">
      <section className="hero">
        <span className="pill">Predict • Rescue • Redistribute</span>
        <h1>Turn surplus food into timely support for communities.</h1>
        <p className="muted">Donors list surplus food with an expiry time, recipients request it, pickup agents deliver it
          — all prioritised by how soon the food expires, with ML-based surplus forecasts for donors.</p>
        <div className="row"><a className="button" href="/login">Log in</a><a className="button ghost-dark" href="/register">Register as donor / recipient</a></div>
        <div className="grid" style={{ marginTop: 28 }}>
          <div className="card"><h3>Donors</h3><p className="muted">Register food, forecast surplus, accept or reject requests.</p></div>
          <div className="card"><h3>Recipients</h3><p className="muted">Search by keyword, category and urgency; request quantities.</p></div>
          <div className="card"><h3>Pickup agents</h3><p className="muted">Collect and deliver accepted requests.</p></div>
          <div className="card"><h3>Admin</h3><p className="muted">Analytics, assignments, expiry sweep, audit trail.</p></div>
        </div>
      </section>
    </main>
  );
}
