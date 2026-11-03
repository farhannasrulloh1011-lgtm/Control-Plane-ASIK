const TONES: Record<string, string> = {
  ACTIVE: "bg-success/10 text-success border-success/30",
  TRIAL: "bg-primary-light text-primary border-primary/20",
  GRACE: "bg-warning/10 text-yellow-700 border-warning/30",
  READ_ONLY: "bg-warning/10 text-yellow-700 border-warning/30",
  SUSPENDED: "bg-danger/10 text-danger border-danger/30",
  EXPIRED: "bg-surface-muted text-text-muted border-border",
  DRAFT: "bg-surface-muted text-text-muted border-border",
  SENT: "bg-primary-light text-primary border-primary/20",
  PAID: "bg-success/10 text-success border-success/30",
  OVERDUE: "bg-danger/10 text-danger border-danger/30",
  CANCELLED: "bg-surface-muted text-text-muted border-border",
  active: "bg-success/10 text-success border-success/30",
  inactive: "bg-surface-muted text-text-muted border-border",
  banned: "bg-danger/10 text-danger border-danger/30",
};

export default function StatusBadge({ status }: { status?: string | null }) {
  if (!status) return <span className="text-text-low">-</span>;
  const tone = TONES[status] || "bg-surface-muted text-text-muted border-border";
  return (
    <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium ${tone}`}>
      {status}
    </span>
  );
}
