import Link from 'next/link';
import { initialsFromName } from '../_lib/PortalDataProvider';

/**
 * A member's photo, or their initials on a soft grey circle when they have
 * none. `size` is in pixels. With `href` the photo links to that profile.
 */
export default function Avatar({
  name,
  imageUrl,
  size,
  ring = false,
  href,
}: {
  name: string;
  imageUrl?: string;
  size: number;
  ring?: boolean;
  href?: string;
}) {
  const className = `avatar${ring ? ' ring' : ''}`;
  const style = { width: size, height: size, fontSize: Math.round(size * 0.32) };
  const inner = imageUrl ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={imageUrl} alt={name} className={className} style={style} />
  ) : (
    <span className={className} style={style} role="img" aria-label={name}>
      {initialsFromName(name)}
    </span>
  );

  if (!href) return inner;
  return (
    <Link href={href} className="avatar-link" aria-label={`${name}'s profile`}>
      {inner}
    </Link>
  );
}
