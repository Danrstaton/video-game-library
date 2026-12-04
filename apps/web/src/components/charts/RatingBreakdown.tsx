import { CATEGORIES } from '../../data/constants.js';
import type { Rating } from '../../types/index.js';

interface RatingBreakdownProps {
  rating: Rating;
  color: string;
  /** Narrower labels for the unfolded-Duo spotlight panel. */
  compact?: boolean;
}

export function RatingBreakdown({ rating, color, compact = false }: RatingBreakdownProps) {
  return (
    <div className="space-y-2.5">
      {CATEGORIES.map((c) => {
        const v = rating[c.key];
        return (
          <div key={c.key} className="flex items-center gap-3">
            <div
              className={`uppercase tracking-wider text-zinc-400 shrink-0 font-medium ${compact ? 'text-[10px] w-[4.5rem]' : 'text-[12px] w-20'}`}
            >
              {c.label}
            </div>
            <div className="flex-1 h-1.5 bg-white/5 rounded-full overflow-hidden">
              <div
                className="h-full rounded-full"
                style={{ width: `${String(v * 10)}%`, background: color }}
              />
            </div>
            <div className="text-[13px] tabular-nums w-5 text-right text-zinc-300 font-medium">
              {v}
            </div>
          </div>
        );
      })}
    </div>
  );
}
