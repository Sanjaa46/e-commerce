import { notFound } from "next/navigation";

/** Every unknown storefront path ends in the storefront's own 404 page. */
export default function UnknownPage() {
  notFound();
}
