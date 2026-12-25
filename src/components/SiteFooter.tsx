import { APP_VERSION } from "@/lib/version";

export function SiteFooter() {
  return (
    <footer className="footer wrap">
      SameKey keeps existing license keys working after hosted checkout tools shut down.{" "}
      <span>{`v${APP_VERSION}`}</span>
    </footer>
  );
}
