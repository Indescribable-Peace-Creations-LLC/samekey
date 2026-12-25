import { APP_VERSION } from "@/lib/version";

export function SiteFooter() {
  return (
    <footer className="footer wrap">
      License keys stay usable after March 31, 2027. <span>{`v${APP_VERSION}`}</span>
    </footer>
  );
}
