export default function CardSkeleton() {
  return (
    <div className="member-card" aria-hidden="true">
      <span className="avatar skeleton" style={{ width: 84, height: 84 }} />
      <div className="member-card-body">
        <div className="skeleton" style={{ height: 14, width: '60%' }} />
        <div className="skeleton" style={{ height: 11, width: '85%', marginTop: 8 }} />
        <div className="skeleton" style={{ height: 11, width: '50%', marginTop: 12 }} />
        <div className="skeleton" style={{ height: 11, width: '40%', marginTop: 10 }} />
        <div className="member-card-foot">
          <div className="skeleton" style={{ height: 11, width: '35%' }} />
          <div className="skeleton" style={{ height: 34, width: 88, borderRadius: 17 }} />
        </div>
      </div>
    </div>
  );
}
