// Soft colour glows fixed behind the whole app. The glass surfaces blur
// whatever is behind them; over flat black they read as grey boxes, so this
// gives them depth and colour to frost. Kept dim so covers stay the focus.
export function AmbientBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 -z-10 pointer-events-none"
      style={{
        background: [
          'radial-gradient(70% 45% at 0% 0%, rgba(212, 165, 116, 0.16), transparent 70%)',
          'radial-gradient(55% 45% at 100% 25%, rgba(99, 102, 241, 0.13), transparent 72%)',
          'radial-gradient(70% 45% at 25% 100%, rgba(20, 184, 166, 0.09), transparent 70%)',
          '#0a0a0c',
        ].join(', '),
      }}
    />
  );
}
