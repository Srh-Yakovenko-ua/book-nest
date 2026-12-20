const TOASTER_SELECTOR = "[data-sonner-toaster]";

export function keepOpenForToasts<TEvent extends Event>(
  onInteractOutside: ((event: TEvent) => void) | undefined,
): (event: TEvent) => void {
  return (event) => {
    if (event.target instanceof Element && event.target.closest(TOASTER_SELECTOR) !== null) {
      event.preventDefault();
    }
    onInteractOutside?.(event);
  };
}
