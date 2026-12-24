import Link from 'next/link'

export default function NotFound() {
  return (
    <>
      <h1 className="text-3xl font-bold">Page not found</h1>
      <p className="my-4">This page does not exist, or the event has been removed.</p>
      <Link href="/" className="button-primary">See all events</Link>
    </>
  )
}
