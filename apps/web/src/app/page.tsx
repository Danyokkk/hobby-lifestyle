import Link from "next/link";
export default function Home() {
  return (
    <main className="grid min-h-dvh place-items-center">
      <Link href="/login" className="title">Hobby Lifestyle</Link>
    </main>
  );
}
