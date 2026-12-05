import { useEffect, useState, type RefObject } from "react";
import type { CityPhoto, CityPhotoFetcher } from "../lib/cityPhoto";

// The city's photo, asked for once the day's header nears the screen (each city once per page),
// so a page view pays only for the days someone scrolls to.
export function useCityPhoto(headRef: RefObject<HTMLHeadingElement | null>, cityPhoto: CityPhotoFetcher | undefined, city: string, country: string) {
  const [photo, setPhoto] = useState<CityPhoto | null>(null);
  useEffect(() => {
    const el = headRef.current;
    if (!el || !cityPhoto || typeof IntersectionObserver === "undefined") return;
    let live = true;
    const seen = new IntersectionObserver((hits) => {
      if (!hits.some((h) => h.isIntersecting)) return;
      seen.disconnect();
      void cityPhoto(city, country).then((p) => live && setPhoto(p));
    }, { rootMargin: "300px 0px" });
    seen.observe(el);
    return () => { live = false; seen.disconnect(); };
  }, [headRef, cityPhoto, city, country]);
  return photo;
}
