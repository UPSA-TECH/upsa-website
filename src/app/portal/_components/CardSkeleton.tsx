export default function CardSkeleton() {
  return (
    <div className="member-card" aria-hidden="true">
      <span className="avatar skeleton" style={{ width: 88, height: 88 }} />
      <div className="skeleton" style={{ height: 14, width: '60%', marginTop: 12 }} />
      <div className="skeleton" style={{ height: 11, width: '80%', marginTop: 8 }} />
      <div className="skeleton" style={{ height: 11, width: '45%', marginTop: 24 }} />
      <div className="member-card-foot">
        <div className="skeleton" style={{ height: 32, width: '100%', borderRadius: 16 }} />
      </div>
    </div>
  );
}
