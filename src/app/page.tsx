import Link from "next/link";

export default function HomePage() {
  return (
    <main style={{ padding: "2rem" }}>
      <h1>Off the Grid</h1>
      <Link href="/play">Play</Link>
    </main>
  );
}
