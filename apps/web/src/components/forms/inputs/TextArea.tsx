import type { TextareaHTMLAttributes } from 'react';

type TextAreaProps = TextareaHTMLAttributes<HTMLTextAreaElement>;

export function TextArea({ className, ...rest }: TextAreaProps) {
  return (
    <textarea
      {...rest}
      className={`w-full glass-field rounded-xl px-3 py-2.5 text-[15px] text-white placeholder-zinc-500 outline-none transition-shadow resize-none ${className ?? ''}`}
    />
  );
}
