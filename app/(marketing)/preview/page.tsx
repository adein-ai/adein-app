import { permanentRedirect } from "next/navigation";

/** The site went live at the root on 2026-08-02; keep old preview links working. */
export default function PreviewRedirect() {
  permanentRedirect("/");
}
