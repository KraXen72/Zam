import { cubicOut } from "svelte/easing";
import { motionOK } from "$lib/utils/motionPreference";

/** `.page-below` in app.css moves the page underneath with the same timing. */
export const PAGE_SLIDE_MS = 280;

/** The horizontal travel, in percent, of a page that is `hidden` (0..1) of the way
 *  off screen. Pages leave towards the end edge, which is the left one in RTL. */
export function pageOffset(hidden: number, rtl: boolean): number {
    return rtl ? -100 * hidden : 100 * hidden;
}

/** Svelte transition: a phone page slides in from the end edge and back out.
 *  Pass `enabled: false` where the same element is a dialog on desktop.
 *
 *  It animates only `transform`. With any property the compositor can't animate
 *  (such as box-shadow), the slide runs on the main thread and stutters while
 *  the new page renders. */
export function pageSlide(node: Element, { enabled = true } = {}) {
    const rtl = getComputedStyle(node).direction === "rtl";
    return {
        duration: enabled && motionOK() ? PAGE_SLIDE_MS : 0,
        easing: cubicOut,
        css: (_shown: number, hidden: number) =>
            `transform: translateX(${pageOffset(hidden, rtl)}%);`,
    };
}
