import type { InputHTMLAttributes } from 'react';

type TextInputProps = InputHTMLAttributes<HTMLInputElement>;

export function TextInput({ className, ...rest }: TextInputProps) {
  return (
    <input
      {...rest}
      className={`w-full glass-field rounded-xl px-3 py-2.5 text-[15px] text-white placeholder-zinc-500 outline-none transition-shadow ${className ?? ''}`}
    />
  );
}
