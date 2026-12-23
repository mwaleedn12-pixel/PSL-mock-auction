import type { CSSProperties } from "react";
import { palette } from "@/data/initialFranchises";
import type { Franchise } from "@/types/auction";

// Pair each franchise's two jersey colors in one soft pool of light.
const lights = [
  ["iu", "0% 0%"], ["kk", "50% -15%"], ["lq", "104% 0%"],
  ["ms", "0% 65%"], ["pz", "21% 115%"], ["qg", "100% 60%"],
  ["hhk", "78% 108%"], ["raw", "52% 122%"],
];
const league = lights.map(([id, position]) => {
  const [primary, secondary] = palette[id];
  return `radial-gradient(ellipse 42% 55% at ${position}, ${primary}38, ${secondary}12 55%, transparent)`;
}).join(", ");

export function stadiumSurface(owner?: Franchise): CSSProperties {
  const [primary, secondary] = owner && palette[owner.id] || [owner?.primaryColor, owner?.secondaryColor];
  return {
    backgroundAttachment: "fixed",
    backgroundImage: owner ? [
      `radial-gradient(ellipse at 0% 0%, ${primary}70, transparent 58%)`,
      `radial-gradient(ellipse at 100% 85%, ${secondary}62, transparent 62%)`,
      `linear-gradient(127deg, ${primary}13 45%, ${secondary}0c 45% 52%, ${primary}18 52%)`,
    ].join(", ") : league,
  };
}
