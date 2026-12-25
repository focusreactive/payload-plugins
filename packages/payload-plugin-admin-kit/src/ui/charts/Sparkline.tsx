import "./charts.css";

export const Sparkline = ({ values }: { values: number[] }) => {
  if (values.length < 2) {
    return null;
  }
  const max = Math.max(1, ...values);
  const points = values
    .map(
      (value, index) =>
        `${((index / (values.length - 1)) * 100).toFixed(2)},${(22 - (value / max) * 20).toFixed(2)}`
    )
    .join(" ");
  return (
    <svg
      aria-hidden="true"
      className="admin-kit-spark"
      focusable="false"
      preserveAspectRatio="none"
      viewBox="0 0 100 24"
    >
      <polyline points={points} vectorEffect="non-scaling-stroke" />
    </svg>
  );
};
