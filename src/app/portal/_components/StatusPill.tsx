const LABELS: Record<string, string> = {
  pending: 'Pending',
  accepted: 'Accepted',
  declined: 'Not available',
  expired: 'Expired',
  cancelled: 'Cancelled',
  active: 'Active',
};

export default function StatusPill({ status, label }: { status: string; label?: string }) {
  return <span className={`status-pill status-${status}`}>{label ?? LABELS[status] ?? status}</span>;
}
