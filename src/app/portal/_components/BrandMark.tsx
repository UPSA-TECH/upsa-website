/** Logo and name as shown on the green bar, so it uses the white logo. */
export default function BrandMark() {
  return (
    <span className="brand-mark">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/images/logos/upsa-logo-white.png" alt="" className="brand-mark-logo" />
      <span>UPSA <span className="sub">Mentor Portal</span></span>
    </span>
  );
}
