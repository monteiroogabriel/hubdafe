"use client";

import { useLayoutEffect, useRef, useState, useTransition } from "react";
import type { TouchEvent } from "react";
import { useRouter } from "next/navigation";

type Gesture = {
  id: number;
  x: number;
  y: number;
  onBar: boolean;
  step: number;
  horizontal: boolean;
};

function isSwipeSurface(target: Element, body: HTMLElement) {
  if (!body.contains(target) || target.closest(
    "a, button, input, select, textarea, label, summary, dialog, iframe, canvas, video, audio, [contenteditable], [role='button'], [role='slider']",
  )) return false;

  for (let element: Element | null = target; element && element !== body; element = element.parentElement) {
    if (element.scrollWidth > element.clientWidth &&
      /auto|scroll/.test(getComputedStyle(element).overflowX)) return false;
  }
  return !window.getSelection()?.toString();
}

export function useWorkspaceSwipe(links: readonly { href: string }[], active: number, pathname: string) {
  const router = useRouter();
  const nav = useRef<HTMLElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const previous = useRef(active);
  const swipeDestination = useRef<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [destination, setDestination] = useState(active);
  const selected = isPending ? destination : active;

  function reset() {
    gesture.current = null;
    nav.current?.removeAttribute("data-dragging");
    nav.current?.style.removeProperty("--glass-drag");
  }

  useLayoutEffect(() => {
    const direction = Math.sign(active - previous.current);
    const navigatedBySwipe = swipeDestination.current === pathname;
    swipeDestination.current = null;
    previous.current = active;
    reset();
    if (!navigatedBySwipe || !direction || active < 0 ||
      !matchMedia("(max-width: 859px) and (prefers-reduced-motion: no-preference)").matches) return;

    const animation = body.current?.animate(
      [{ translate: `${direction * 20}px 0`, opacity: .8 }, { translate: "0 0", opacity: 1 }],
      { duration: 250, easing: "cubic-bezier(.16, 1, .3, 1)" },
    );
    return () => animation?.cancel();
  }, [active, pathname]);

  function onTouchStart(event: TouchEvent) {
    reset();
    if (event.touches.length !== 1 || active < 0 || isPending || !nav.current || !body.current ||
      !matchMedia("(max-width: 859px)").matches || !(event.target instanceof Element)) return;

    const touch = event.touches[0];
    const onBar = nav.current.contains(event.target);
    if (!onBar && (links.length < 2 || links.some(link => link.href === "/profissionais") ||
      touch.clientX < 24 || touch.clientX > window.innerWidth - 24 ||
      !isSwipeSurface(event.target, body.current))) return;

    const step = nav.current.querySelector("a")?.getBoundingClientRect().width;
    if (step) gesture.current = { id: touch.identifier, x: touch.clientX, y: touch.clientY, onBar, step, horizontal: false };
  }

  function onTouchMove(event: TouchEvent) {
    const start = gesture.current;
    const touch = event.touches[0];
    if (!start) return;
    if (event.touches.length !== 1 || touch.identifier !== start.id) return reset();

    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (!start.horizontal) {
      if (Math.abs(dy) > 10 && Math.abs(dy) >= Math.abs(dx)) return reset();
      if (Math.abs(dx) < 10 || Math.abs(dx) < 1.4 * Math.abs(dy)) return;
      start.horizontal = true;
    }

    // Content moves to the previous or next screen, while the bar follows the finger.
    const delta = start.onBar ? dx / start.step : -dx / (2 * start.step);
    const limit = start.onBar ? links.length : 1;
    const index = Math.max(0, Math.min(links.length - 1, active + Math.max(-limit, Math.min(limit, delta))));
    nav.current?.setAttribute("data-dragging", "");
    nav.current?.style.setProperty("--glass-drag", String(index));
  }

  function onTouchEnd(event: TouchEvent) {
    const start = gesture.current;
    const touch = Array.from(event.changedTouches).find(item => item.identifier === start?.id);
    reset();
    if (!start?.horizontal || !touch) return;

    const dx = touch.clientX - start.x;
    const offset = start.onBar ? Math.sign(dx) * Math.max(1, Math.round(Math.abs(dx) / start.step)) : -Math.sign(dx);
    const threshold = start.onBar ? Math.min(38, start.step * .45) : 64;
    const next = Math.max(0, Math.min(links.length - 1, active + offset));
    const href = links[next]?.href;
    if (Math.abs(dx) < threshold || next === active || !href) return;

    swipeDestination.current = href;
    setDestination(next);
    startTransition(() => router.push(href));
  }

  return { nav, body, selected, onTouchStart, onTouchMove, onTouchEnd, onTouchCancel: reset };
}
