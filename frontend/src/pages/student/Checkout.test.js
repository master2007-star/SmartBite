import { act } from "react";
import { createRoot } from "react-dom/client";
import { SlotPicker } from "./Checkout";

jest.mock("react-router-dom", () => ({
  Link: ({ children }) => children,
  useNavigate: () => jest.fn(),
  useParams: () => ({}),
}));
jest.mock("@/store/MeContext", () => ({ useMe: () => ({ timetable: null }) }));

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

function render(ui) {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => root.render(ui));
  return {
    container,
    unmount: () => {
      act(() => root.unmount());
      container.remove();
    },
  };
}

const baseProps = {
  slot: { type: "asap", time: null },
  setSlot: jest.fn(),
  info: { min: 5, max: 9 },
  slots: [],
  kitchenLoad: null,
  slotsLoading: false,
  slotsError: null,
  onRetrySlots: jest.fn(),
  onPickNextSlot: jest.fn(),
};

describe("checkout slot availability", () => {
  test("does not offer generated fallback slots while live availability is loading", () => {
    const { container, unmount } = render(<SlotPicker {...baseProps} slotsLoading />);

    expect(container.querySelector('[data-testid="slots-loading"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="slot-scheduled"]').disabled).toBe(true);
    expect(container.querySelector('[data-testid^="slot-option-"]')).toBeNull();
    unmount();
  });

  test("keeps scheduled checkout paused and retries when live availability fails", () => {
    const onRetrySlots = jest.fn();
    const { container, unmount } = render(<SlotPicker {...baseProps} slotsError="Network unavailable" onRetrySlots={onRetrySlots} />);

    expect(container.querySelector('[data-testid="slots-error"]').textContent).toContain("Scheduled checkout is paused");
    expect(container.querySelector('[data-testid="slot-scheduled"]').disabled).toBe(true);
    act(() => container.querySelector('[data-testid="slots-retry-button"]').click());
    expect(onRetrySlots).toHaveBeenCalledTimes(1);
    unmount();
  });
});
