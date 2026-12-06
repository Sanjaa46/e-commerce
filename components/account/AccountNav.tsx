"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** The account area's menu; the current page is marked for screen readers too. */
export function AccountNav({
  items,
  label,
  logout,
}: {
  items: { href: string; path: string; label: string }[];
  label: string;
  logout: string;
}) {
  const pathname = usePathname();
  return (
    <nav className="account-nav" aria-label={label}>
      <ul>
        {items.map((item) => {
          const current = item.path === "/account" ? pathname === item.path : pathname.startsWith(item.path);
          return (
            <li key={item.path}>
              <Link href={item.href} className="account-nav-link" aria-current={current ? "page" : undefined}>
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
      <form action="/api/auth/logout" method="post">
        <button type="submit" className="btn btn-quiet btn-sm account-logout">
          {logout}
        </button>
      </form>
    </nav>
  );
}
