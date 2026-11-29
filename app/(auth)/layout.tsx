import React from 'react';

// Centering column for /login and /register (docs/design/Task Manager Sign In.html).
// Background gradient + fonts come from globals.css; ≤480px the column is top-aligned.
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center pb-8 pl-[max(16px,env(safe-area-inset-left))] pr-[max(16px,env(safe-area-inset-right))] pt-8 text-[14px] leading-normal max-[480px]:justify-start max-[480px]:pt-[max(40px,env(safe-area-inset-top))]">
      {children}
    </div>
  );
}
