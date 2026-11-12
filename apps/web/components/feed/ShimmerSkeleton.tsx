'use client';

export function FeedSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="feed__list" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <div className="feed-skel" key={i}>
          <span className="feed-skel__left">
            <span className="shimmer feed-skel__icon" />
            <span
              className="shimmer feed-skel__name"
              style={{ width: `${58 + ((i * 23) % 46)}px` }}
            />
          </span>
          <span className="shimmer feed-skel__payout" />
        </div>
      ))}
    </div>
  );
}

