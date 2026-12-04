import { CARD_SIZE, shareCard } from "@/lib/share-card";

// Each suburb page gets its own preview with its own numbers.
export const alt = "Suburb Watch: prices, forecast and what it takes to buy";
export const size = CARD_SIZE;
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  return shareCard(decodeURIComponent(name));
}
