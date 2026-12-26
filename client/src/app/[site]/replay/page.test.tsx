import { act, fireEvent } from "@testing-library/react";
import { hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import SessionReplayPage from "./page";

vi.mock("next-intl", () => ({ useExtracted: () => (text: string) => text }));
vi.mock("@/hooks/useIsProduction", () => ({ useAppEnv: () => "self-hosted" }));
vi.mock("@/hooks/useSetPageTitle", () => ({ useSetPageTitle: () => {} }));
vi.mock("@/components/replay/replayStore", () => ({
  useReplayStore: () => ({ minDuration: 0, sessionId: "test" }),
}));
vi.mock("@/api/analytics/hooks/sessionReplay/useGetSessionReplays", () => ({
  useGetSessionReplays: () => ({ isLoading: false, data: { pages: [{ data: [{}] }] } }),
}));
vi.mock("@/lib/filterGroups", () => ({ SESSION_REPLAY_PAGE_FILTERS: [] }));
vi.mock("@/components/DisabledOverlay", () => ({
  DisabledOverlay: ({ children }: React.PropsWithChildren) => children,
}));
vi.mock("@/components/NothingFound", () => ({ NothingFound: () => null }));
vi.mock("@/components/replay/ReplayBreadcrumbs", () => ({ ReplayBreadcrumbs: () => null }));
vi.mock("@/components/replay/player/ReplayPlayer", () => ({ ReplayPlayer: () => null }));
vi.mock("../components/SubHeader/SubHeader", () => ({ SubHeader: () => null }));
vi.mock("./components/EnableSessionReplay", () => ({ EnableSessionReplay: () => null }));
vi.mock("./components/ReplayList", () => ({
  ReplayList: ({ onSelect }: { onSelect?: () => void }) => <button onClick={onSelect}>Select</button>,
}));
vi.mock("@/components/Sessions/ReplayDrawer", () => ({
  ReplayDrawer: ({ open }: { open: boolean }) => (open ? <div>Drawer</div> : null),
}));

let root: Root | undefined;
afterEach(() => {
  act(() => root?.unmount());
  vi.unstubAllGlobals();
});

it("hydrates replay without a server viewport and switches the drawer at 768px", async () => {
  const target = document.createElement("div");
  target.innerHTML = renderToString(<SessionReplayPage />);
  let width = 767;
  vi.stubGlobal("matchMedia", (query: string) => ({
    get matches() {
      return query === "(max-width: 767px)" && width < 768;
    },
  }));
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    }
  );
  const onRecoverableError = vi.fn();
  await act(async () => {
    root = hydrateRoot(target, <SessionReplayPage />, { onRecoverableError });
  });
  expect(onRecoverableError).not.toHaveBeenCalled();
  fireEvent.click(target.querySelector("button")!);
  expect(target.textContent).toContain("Drawer");
  width = 768;
  fireEvent(window, new Event("resize"));
  expect(target.textContent).not.toContain("Drawer");
});
