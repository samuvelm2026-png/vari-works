export default function Skeleton({ variant = "list" }) {
  const dashboard = variant === "dashboard";
  return (
    <div
      className={"vw-skeleton sk-" + variant}
      role="status"
      aria-busy="true"
      aria-label={"Loading " + variant}
    >
      {dashboard && (
        <>
          <div className="sk-metrics" aria-hidden="true">
            {Array.from({ length: 8 }, (_, i) => (
              <div key={i}>
                <i />
                <i />
                <i />
              </div>
            ))}
          </div>
          <div className="sk-chart" aria-hidden="true">
            <i />
            <i />
            <div />
          </div>
        </>
      )}
      <div className="sk-table" aria-hidden="true">
        {Array.from({ length: variant === "panel" ? 3 : 6 }, (_, i) => (
          <div key={i}>
            <i />
            <i />
            <i />
            <i />
          </div>
        ))}
      </div>
    </div>
  );
}
