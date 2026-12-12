interface BrandLogoProps {
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<BrandLogoProps['size']>, string> = {
  xs: 'h-7 w-7 rounded-lg',
  sm: 'h-9 w-9 rounded-xl',
  md: 'h-10 w-10 rounded-2xl',
  lg: 'h-12 w-12 rounded-2xl',
};

export function BrandLogo({ size = 'sm', className = '' }: BrandLogoProps) {
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center bg-gradient-to-br from-violet-600 via-indigo-600 to-violet-700 shadow-md shadow-violet-950/35 ${SIZE_CLASSES[size]} ${className}`}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 64 64"
        fill="none"
        className="h-[62%] w-[62%]"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M15 24C19.5 16.5 28 13 37 15.5C41.5 16.8 45.2 19.6 47.6 23.4"
          stroke="white"
          strokeWidth="4.6"
          strokeLinecap="round"
        />
        <path
          d="M41.5 23.5H49V16"
          stroke="white"
          strokeWidth="4.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M49 40C44.5 47.5 36 51 27 48.5C22.5 47.2 18.8 44.4 16.4 40.6"
          stroke="white"
          strokeWidth="4.6"
          strokeLinecap="round"
        />
        <path
          d="M22.5 40.5H15V48"
          stroke="white"
          strokeWidth="4.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="32" cy="32" r="5" fill="white" />
      </svg>
    </span>
  );
}
