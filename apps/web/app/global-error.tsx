"use client";

export default function GlobalError({
  error,
  reset
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body
        style={{
          alignItems: "center",
          background: "#f4f4f5",
          display: "flex",
          fontFamily: "system-ui, sans-serif",
          justifyContent: "center",
          margin: 0,
          minHeight: "100vh",
          padding: 24
        }}
      >
        <div
          style={{
            background: "#fff",
            border: "1px solid #e4e4e7",
            borderRadius: 12,
            boxShadow: "0 8px 30px rgba(0,0,0,0.08)",
            maxWidth: 420,
            padding: 24
          }}
        >
          <h1 style={{ fontSize: "1.25rem", margin: "0 0 8px" }}>NexusRef cannot load</h1>
          <p style={{ color: "#52525b", fontSize: 14, lineHeight: 1.5, margin: "0 0 16px" }}>
            {error.message || "A fatal error occurred."}
          </p>
          <button
            onClick={() => reset()}
            style={{
              background: "#115e59",
              border: 0,
              borderRadius: 8,
              color: "#fff",
              cursor: "pointer",
              fontWeight: 600,
              padding: "10px 16px"
            }}
            type="button"
          >
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}
