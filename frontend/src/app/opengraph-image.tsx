import { HOME_SUBURB } from "@/lib/api/suburbs";
import { CARD_SIZE, shareCard } from "@/lib/share-card";

// The home page's link preview: the suburb the landing page opens on.
export const alt = `Suburb Watch: looking to buy in ${HOME_SUBURB}?`;
export const size = CARD_SIZE;
export const contentType = "image/png";

export default function Image() {
  return shareCard(HOME_SUBURB);
}
