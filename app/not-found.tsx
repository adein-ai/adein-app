import Link from "next/link";

export default function NotFound() {
  return (
    <main
      style={{
        minHeight: "100vh",
        display: "grid",
        placeItems: "center",
        padding: "2rem",
        background: "#0a0d10",
        color: "#f5f7f8",
        textAlign: "center",
      }}
    >
      <div>
        <p style={{ margin: 0, color: "#8d9aa5" }}>404</p>
        <h1 style={{ margin: "0.5rem 0" }}>Page not found</h1>
        <p style={{ color: "#aab4bc" }}>
          This address does not exist in the ClerAEO application.
        </p>
        <Link href="/" style={{ color: "#66e3c4" }}>
          Return to ClerAEO
        </Link>
      </div>
    </main>
  );
}
