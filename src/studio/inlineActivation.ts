import { useCallback, useLayoutEffect, useRef } from "react";

const DOUBLE_CLICK_WINDOW_MS = 400;

/** Give a double-click time to land before the inspector moves or covers the text. */
export function useInlineActivation(onActivate?: () => void) {
  const pending = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const cancel = useCallback(() => {
    clearTimeout(pending.current);
    pending.current = undefined;
  }, []);
  useLayoutEffect(() => cancel, [cancel]);

  const activate = (clickCount: number) => {
    cancel();
    if (!onActivate) return;
    if (clickCount === 0) onActivate();
    else pending.current = setTimeout(onActivate, DOUBLE_CLICK_WINDOW_MS);
  };
  return { activate, cancel };
}
