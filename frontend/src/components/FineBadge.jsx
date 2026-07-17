export default function FineBadge({ amount }) {
  const val = Number(amount) || 0;

  if (val <= 0) {
    return (
      <span className="inline-flex items-center rounded-full bg-emerald-50 text-emerald-700 px-2.5 py-0.5 text-xs font-medium">
        No fine
      </span>
    );
  }

  return (
    <span className="inline-flex items-center rounded-full bg-red-50 text-red-700 px-2.5 py-0.5 text-xs font-medium">
      ₹{val.toFixed(2)}
    </span>
  );
}