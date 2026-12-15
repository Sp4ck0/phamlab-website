// Where a reservation was booked: the site's name and logo, worked out from the https link
// the traveler saved on the hotel or transport row. Only the domain is sent to the icon service.
const KNOWN: [string, string][] = [
  ["booking.com", "Booking.com"], ["expedia.", "Expedia"], ["hotels.com", "Hotels.com"], ["airbnb.", "Airbnb"],
  ["agoda.", "Agoda"], ["trip.com", "Trip.com"], ["kayak.", "Kayak"], ["vrbo.com", "Vrbo"], ["priceline.com", "Priceline"],
  ["hotwire.com", "Hotwire"], ["orbitz.com", "Orbitz"], ["travelocity.com", "Travelocity"], ["trivago.", "trivago"],
  ["hostelworld.com", "Hostelworld"], ["rakuten.", "Rakuten Travel"], ["jalan.net", "Jalan"], ["ikyu.com", "Ikyu"],
  ["marriott.com", "Marriott"], ["hilton.com", "Hilton"], ["hyatt.com", "Hyatt"], ["ihg.com", "IHG"], ["accor.com", "Accor"],
  ["wyndhamhotels.com", "Wyndham"], ["choicehotels.com", "Choice Hotels"], ["radissonhotels.com", "Radisson"],
  ["delta.com", "Delta"], ["united.com", "United"], ["aa.com", "American Airlines"], ["alaskaair.com", "Alaska Airlines"],
  ["southwest.com", "Southwest"], ["jetblue.com", "JetBlue"], ["britishairways.com", "British Airways"],
  ["lufthansa.com", "Lufthansa"], ["airfrance.", "Air France"], ["klm.", "KLM"], ["cathaypacific.com", "Cathay Pacific"],
  ["singaporeair.com", "Singapore Airlines"], ["ana.co.jp", "ANA"], ["jal.co.jp", "JAL"], ["koreanair.com", "Korean Air"],
  ["china-airlines.com", "China Airlines"], ["evaair.com", "EVA Air"], ["emirates.com", "Emirates"], ["qatarairways.com", "Qatar Airways"],
  ["trainline.", "Trainline"], ["raileurope.com", "Rail Europe"], ["omio.", "Omio"], ["12go.asia", "12Go"], ["klook.com", "Klook"],
  ["viator.com", "Viator"], ["getyourguide.", "GetYourGuide"], ["amtrak.com", "Amtrak"], ["flixbus.", "FlixBus"],
];

export interface BookingSite {
  name: string;
  host: string;
  iconUrl: string;
  href: string;
}

/** The booking site behind an https link, or null for anything else (a bad or non-https link). */
export function bookingSite(url: string | undefined): BookingSite | null {
  if (!url) return null;
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  if (u.protocol !== "https:") return null;
  const host = u.hostname.toLowerCase().replace(/^(www|m|secure)\./, "");
  const known = KNOWN.find(([key]) => (key.endsWith(".") ? `.${host}.`.includes(`.${key}`) : host === key || host.endsWith(`.${key}`)));
  return {
    name: known ? known[1] : host,
    host,
    iconUrl: `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=32`,
    href: u.href,
  };
}
