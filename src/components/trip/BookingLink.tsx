import { bookingSite } from "../../lib/bookingSite";

// One tap to the reservation: the booking site's logo and name, opening its page in a new tab.
// Renders nothing unless the link is a valid https address.
export function BookingLink({ url, label }: { url: string | undefined; label?: string }) {
  const site = bookingSite(url);
  if (!site) return null;
  return (
    <a className="tl-link booking-link" href={site.href} target="_blank" rel="noopener noreferrer" title={`Open on ${site.name}`}>
      <img
        className="booking-icon"
        src={site.iconUrl}
        alt=""
        width={16}
        height={16}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={(e) => { e.currentTarget.style.display = "none"; }}
      />
      {label ?? site.name}
    </a>
  );
}
