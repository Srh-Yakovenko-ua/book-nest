export type HeadingArrival = {
  consumeHeadingFocus: () => boolean;
  requestHeadingFocus: () => void;
};

export function createHeadingArrival(): HeadingArrival {
  const arrival = { focusHeading: false };

  return {
    consumeHeadingFocus() {
      const requested = arrival.focusHeading;
      arrival.focusHeading = false;
      return requested;
    },
    requestHeadingFocus() {
      arrival.focusHeading = true;
    },
  };
}
