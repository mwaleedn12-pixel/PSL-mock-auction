import Image from "next/image";
import { Franchise } from "@/types/auction";

type FranchiseLogoProps = {
  franchise: Franchise;
  size?: number;
  className?: string;
};

export function FranchiseLogo({ franchise, size = 48, className = "" }: FranchiseLogoProps) {
  const logoSize = Math.round(size * 0.86);
  // Existing browser data may still contain the previous custom .svg paths.
  // Use the current franchise PNG for those legacy values.
  const defaultLogo = `/team-logos/${franchise.id}.png`;
  const logoSrc = franchise.logo?.endsWith(".png") ? franchise.logo : defaultLogo;

  return (
    <span
      role="img"
      aria-label={`${franchise.name} logo`}
      className={`inline-flex shrink-0 items-center justify-center rounded-2xl border p-0.5 ${className}`}
      style={{
        width: size,
        height: size,
        borderColor: `${franchise.secondaryColor}b3`,
        background: `linear-gradient(145deg, ${franchise.primaryColor}, ${franchise.secondaryColor})`,
        boxShadow: `0 8px 22px ${franchise.primaryColor}38`,
      }}
    >
      <Image
        src={logoSrc}
        alt=""
        aria-hidden="true"
        width={logoSize}
        height={logoSize}
        className="h-full w-full object-contain drop-shadow-md"
        unoptimized
      />
    </span>
  );
}
