"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { api, type Me } from "@/lib/api";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faHouse,
  faClockRotateLeft,
  faPaperPlane,
  faCreditCard,
  faFileLines,
  faUser,
  faShieldHalved,
  faBell,
  faCircleQuestion,
  faUserShield,
} from "@fortawesome/free-solid-svg-icons";

const links = [
  { href: "/", label: "Home", icon: faHouse },
  { href: "/Activity", label: "Activity", icon: faClockRotateLeft },
  { href: "/Transaction", label: "Send and request", icon: faPaperPlane },
  { href: "/Cards", label: "Cards", icon: faCreditCard },
  { href: "/Statements", label: "Statements", icon: faFileLines },
  { href: "/Profile", label: "Profile", icon: faUser },
  { href: "/Notifications", label: "Notifications", icon: faBell },
  { href: "/Security", label: "Security", icon: faShieldHalved },
  { href: "/Help", label: "Help and support", icon: faCircleQuestion },
];

const adminLink = { href: "/admin", label: "Admin console", icon: faUserShield };

// Shown in the bottom bar on small screens (Send goes in the center)
const mobileOrder = ["/", "/Activity", "/Transaction", "/Cards", "/Profile"];
const mobileLabels: Record<string, string> = { "/Transaction": "Send" };

const Navbar = () => {
  const pathname = usePathname();
  const [isAdmin, setIsAdmin] = useState(false);

  // The admin link only appears for administrators. Any failure (signed out, offline) just hides it.
  useEffect(() => {
    let alive = true;
    api<Me>("/me")
      .then((m) => alive && setIsAdmin(m.role === "admin"))
      .catch(() => alive && setIsAdmin(false));
    return () => {
      alive = false;
    };
  }, [pathname]);
  const sideLinks = isAdmin ? [...links, adminLink] : links;

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);

  const mobileLinks = mobileOrder
    .map((href) => links.find((l) => l.href === href))
    .filter((l): l is (typeof links)[number] => Boolean(l));

  return (
    <>
      {/* Large screens: sidebar */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col gap-1.5 overflow-y-auto bg-[#0B1030] p-5 lg:flex">
        <div className="flex items-center gap-2.5 px-2 pb-7">
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-[#5B7CFF] to-[#8A5CFF] text-lg font-extrabold text-white">
            N
          </div>
          <h1 className="text-lg font-extrabold tracking-[0.14em] text-white">NOVA</h1>
        </div>

        <nav aria-label="Main">
          <ul className="flex flex-col gap-1.5">
            {sideLinks.map(({ href, label, icon }) => {
              const active = isActive(href);
              return (
                <li key={href}>
                  <Link
                    href={href}
                    aria-current={active ? "page" : undefined}
                    className={`flex h-12 items-center gap-3 rounded-2xl px-3.5 text-[15px] font-bold transition-colors ${
                      active
                        ? "bg-white/15 text-white"
                        : "text-[#B6BCE0] hover:bg-white/10 hover:text-white"
                    }`}
                  >
                    <FontAwesomeIcon icon={icon} className="w-5" />
                    {label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </aside>

      {/* Small screens: floating bottom bar */}
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-50 flex h-[72px] items-center justify-around rounded-t-3xl bg-[#0B1030] pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_rgba(11,16,48,0.25)] lg:hidden"
      >
        {mobileLinks.map(({ href, label, icon }) => {
          const active = isActive(href);
          const isSend = href === "/Transaction";

          if (isSend) {
            return (
              <div key={href} className="relative flex h-full w-16 items-end justify-center pb-2.5">
                <Link
                  href={href}
                  aria-label="Send and request"
                  aria-current={active ? "page" : undefined}
                  className={`absolute -top-8 grid h-16 w-16 place-items-center rounded-full bg-gradient-to-br from-[#5B7CFF] to-[#8A5CFF] text-white shadow-[0_8px_20px_rgba(91,124,255,0.5)] ring-4 ring-[#F3F4FA] ${
                    active ? "brightness-110" : ""
                  }`}
                >
                  <FontAwesomeIcon icon={icon} className="text-2xl" />
                </Link>
                <span aria-hidden="true" className={`text-[11px] font-bold ${active ? "text-white" : "text-[#A9B0D6]"}`}>
                  {mobileLabels[href]}
                </span>
              </div>
            );
          }

          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`flex min-h-12 min-w-14 flex-col items-center justify-center gap-1 text-[11px] font-bold transition-colors ${
                active ? "text-white" : "text-[#A9B0D6]"
              }`}
            >
              <FontAwesomeIcon icon={icon} className="text-lg" />
              {mobileLabels[href] ?? label}
            </Link>
          );
        })}
      </nav>
    </>
  );
};

export default Navbar;