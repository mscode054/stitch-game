import React from 'react';

interface StitchLogoProps {
  className?: string;
}

export const StitchLogo: React.FC<StitchLogoProps> = ({
  className = 'w-7 h-7',
}) => {
  return (
    <div
      className={`inline-flex items-center justify-center rounded-lg bg-[#1C1B18] dark:bg-[#ECEAE4] border border-black/10 dark:border-white/15 ${className}`}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 28 28"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-4 h-4"
      >
        <path
          d="M7 10.5C10.5 7 17.5 7 21 10.5"
          stroke="#FAF8F3"
          strokeWidth="2.3"
          strokeLinecap="round"
          strokeDasharray="2.5 3"
          className="dark:stroke-[#181B24]"
        />
        <path
          d="M7 17.5C10.5 21 17.5 21 21 17.5"
          stroke="#FAF8F3"
          strokeWidth="2.3"
          strokeLinecap="round"
          strokeDasharray="2.5 3"
          className="dark:stroke-[#181B24]"
        />
        <path
          d="M6.5 21.5L21.5 6.5"
          stroke="#7FDAB0"
          strokeWidth="2.5"
          strokeLinecap="round"
          className="dark:stroke-[#16593C]"
        />
        <circle
          cx="21"
          cy="7"
          r="1.7"
          fill="#7FDAB0"
          className="dark:fill-[#16593C]"
        />
      </svg>
    </div>
  );
};
