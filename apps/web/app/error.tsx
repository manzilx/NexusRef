"use client";

import { useEffect } from "react";

export default function Error({
  error,
  reset
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("app segment error", error);
  }, [error]);

  return (
    <div className="error-boundary-root">
      <div className="error-boundary-card">
        <h1>Something went wrong</h1>
        <p className="error-boundary-detail">{error.message || "An unexpected error occurred."}</p>
        <button className="error-boundary-retry" onClick={() => reset()} type="button">
          Try again
        </button>
      </div>
    </div>
  );
}
