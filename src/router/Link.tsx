import type { AnchorHTMLAttributes, MouseEvent } from "react";
import { navigate, toHref, usePath } from "./history";

type LinkProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & {
  to: string;
  /** Mark the link with aria-current="page" when it points at the current path. */
  markCurrent?: boolean;
};

/** An in-app link. Plain clicks navigate without a reload; modified clicks behave like a normal link. */
export function Link({
  to,
  markCurrent = true,
  onClick,
  children,
  ...rest
}: LinkProps) {
  const path = usePath();

  function handleClick(event: MouseEvent<HTMLAnchorElement>) {
    onClick?.(event);
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }
    event.preventDefault();
    navigate(to);
  }

  return (
    <a
      {...rest}
      href={toHref(to)}
      aria-current={markCurrent && path === to ? "page" : undefined}
      onClick={handleClick}
    >
      {children}
    </a>
  );
}
