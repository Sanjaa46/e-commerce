import type { WidgetPlan } from "@/lib/voicollo/config";

/**
 * The embed snippet Voicollo gives (docs/03 §1.1). Rendered by the storefront layout
 * only — never in /lab or /admin. Nothing at all when no key is configured.
 */
export function VoicolloWidget({ plan, identityToken }: { plan: WidgetPlan; identityToken?: string | null }) {
  if (!plan.render) return null;
  return <script src={plan.src} data-key={plan.key} data-identity-token={identityToken ?? undefined} async />;
}
