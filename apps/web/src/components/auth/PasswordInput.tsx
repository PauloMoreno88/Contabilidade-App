"use client";

import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { authCopy } from "@/config/auth";

/** Password input with a button that shows or hides what was typed. */
export function PasswordInput({ className, ...rest }: Omit<React.InputHTMLAttributes<HTMLInputElement>, "type">) {
  const [visible, setVisible] = useState(false);
  const label = visible ? authCopy.hidePassword : authCopy.showPassword;
  return (
    <div className="relative">
      <input {...rest} type={visible ? "text" : "password"} className={`${className ?? ""} pr-11`} />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={label}
        aria-pressed={visible}
        title={label}
        className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-r-[inherit] text-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-brand"
      >
        {visible ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
      </button>
    </div>
  );
}
