import Image from "next/image";
import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement>;

export function MonogramMark({
  className = "h-9 w-9",
  inverted = false,
}: {
  className?: string;
  inverted?: boolean;
}) {
  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-lg bg-[#FFFDF9] p-0.5 select-none dark:bg-[#EFE8DB] ${
        inverted
          ? "shadow-xs ring-1 ring-black/10"
          : "border border-[var(--border-hairline)]"
      } ${className}`}
    >
      <Image
        src="/logo.png"
        alt=""
        width={72}
        height={72}
        priority
        className="h-full w-full object-contain"
      />
    </span>
  );
}

export function IconCollection({ className = "h-5 w-5", ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <rect x="3" y="3" width="14" height="14" />
      <path d="M6.5 7.5h7M6.5 10.5h7M6.5 13.5h4.5" />
    </svg>
  );
}

export function IconPlus({ className = "h-5 w-5", ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="square"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path d="M10 4v12M4 10h12" />
    </svg>
  );
}

export function IconSearch({ className = "h-5 w-5", ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="square"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <circle cx="9" cy="9" r="5.5" />
      <path d="M13.5 13.5L17 17" />
    </svg>
  );
}

export function IconSun({ className = "h-5 w-5", ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="square"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <circle cx="10" cy="10" r="3.5" />
      <path d="M10 2.5v2M10 15.5v2M2.5 10h2M15.5 10h2M4.7 4.7l1.4 1.4M13.9 13.9l1.4 1.4M15.3 4.7l-1.4 1.4M6.1 13.9l-1.4 1.4" />
    </svg>
  );
}

export function IconMoon({ className = "h-5 w-5", ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path d="M15.5 12.2A6.2 6.2 0 0 1 7.8 4.5a6.5 6.5 0 1 0 7.7 7.7Z" />
    </svg>
  );
}

export function IconClock({ className = "h-4 w-4", ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="square"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <circle cx="10" cy="10" r="7" />
      <path d="M10 6v4.2l2.8 1.6" />
    </svg>
  );
}

export function IconUsers({ className = "h-4 w-4", ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="square"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <circle cx="8" cy="7" r="3" />
      <path d="M3 16.5c0-2.6 2.2-4.5 5-4.5s5 1.9 5 4.5" />
      <path d="M13.5 5.5a2.5 2.5 0 0 1 0 4.5M14.5 12.2c1.6.5 2.8 1.9 2.8 4.3" />
    </svg>
  );
}

export function IconUser({ className = "h-5 w-5", ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="square"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <circle cx="10" cy="7" r="3.2" />
      <path d="M4 16.8c0-3 2.7-5 6-5s6 2 6 5" />
    </svg>
  );
}

export function IconArrowLeft({ className = "h-4 w-4", ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="square"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path d="M16 10H4.5M9.5 5L4.5 10l5 5" />
    </svg>
  );
}

export function IconChevronLeft({ className = "h-4 w-4", ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="square"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path d="M12.5 4.5L7 10l5.5 5.5" />
    </svg>
  );
}

export function IconChevronRight({
  className = "h-4 w-4",
  ...props
}: IconProps) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="square"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path d="M7.5 4.5L13 10l-5.5 5.5" />
    </svg>
  );
}

export function IconExternalLink({
  className = "h-4 w-4",
  ...props
}: IconProps) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="square"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path d="M11.5 3.5h5v5M16 4l-7 7M14.5 11.5v4.5h-11v-11h4.5" />
    </svg>
  );
}

export function IconTrash({ className = "h-4 w-4", ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="square"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path d="M3.5 5.5h13M7.5 5.5v-2h5v2M5.5 5.5l.7 11h7.6l.7-11" />
    </svg>
  );
}

export function IconImage({ className = "h-5 w-5", ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="square"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <rect x="2.5" y="4" width="15" height="12" />
      <circle cx="7" cy="8" r="1.25" />
      <path d="M3.5 14.5l4-4 3 3 2.5-2.5 3.5 3.5" />
    </svg>
  );
}

export function IconCheck({ className = "h-4 w-4", ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="square"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path d="M4.5 10.5l3.5 3.5 7.5-8" />
    </svg>
  );
}

export function IconLink({ className = "h-4 w-4", ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="square"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path d="M8.5 11.5l3-3M7 13l-1.5 1.5a3 3 0 0 1-4.2-4.2L4 7.5a3 3 0 0 1 4.2 0M13 7l1.5-1.5a3 3 0 0 1 4.2 4.2L16 12.5a3 3 0 0 1-4.2 0" />
    </svg>
  );
}

export function IconPlay({ className = "h-4 w-4", ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="currentColor"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path d="M6 4.5l10 5.5-10 5.5V4.5Z" />
    </svg>
  );
}

export function IconClose({ className = "h-5 w-5", ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="square"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path d="M5 5l10 10M15 5L5 15" />
    </svg>
  );
}

export function IconEye({ className = "h-4 w-4", ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="square"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path d="M2.5 10s3-5 7.5-5 7.5 5 7.5 5-3 5-7.5 5-7.5-5-7.5-5Z" />
      <circle cx="10" cy="10" r="2" />
    </svg>
  );
}

export function IconEyeOff({ className = "h-4 w-4", ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="square"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path d="M3 3l14 14M8.5 5.2A7.7 7.7 0 0 1 10 5c4.5 0 7.5 5 7.5 5a12.8 12.8 0 0 1-2.5 3.1M11.6 14.8A7.7 7.7 0 0 1 10 15c-4.5 0-7.5-5-7.5-5a13 13 0 0 1 3-3.4" />
    </svg>
  );
}

export function IconPot({ className = "h-5 w-5", ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path d="M4.5 9h11v5a2 2 0 0 1-2 2h-7a2 2 0 0 1-2-2V9Z" />
      <path d="M2.5 9h15" />
      <path d="M3.5 6.5h13" />
      <path d="M8.5 6.5V4.5h3v2" />
    </svg>
  );
}

export function IconRefresh({ className = "h-4 w-4", ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path d="M16 10a6 6 0 1 1-1.76-4.24" />
      <path d="M16 4v4h-4" />
    </svg>
  );
}

export function IconSliders({ className = "h-4 w-4", ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="square"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path d="M3 5.5h5M11.5 5.5H17M8 3.5v4" />
      <path d="M3 10h9M15.5 10H17M12 8v4" />
      <path d="M3 14.5h3M9.5 14.5H17M6 12.5v4" />
    </svg>
  );
}
