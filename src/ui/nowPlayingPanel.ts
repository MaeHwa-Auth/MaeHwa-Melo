interface NowPlayingPanelOptions {
  app: HTMLElement;
  windowWidth: () => number;
  sidebarCompact: () => boolean;
  sidebarMaximized: () => boolean;
  setSidebarAutoCollapsing: (value: boolean) => void;
  sidebarAutoCollapsing: () => boolean;
  setSidebarCompact: (compact: boolean) => void;
  nowPlayingWidth: () => number;
  maxNowPlayingWidth: () => number;
  setNowPlayingOpen: (open: boolean) => void;
  setNowPlayingOpening: (opening: boolean) => void;
  nowPlayingClosing: () => boolean;
  setNowPlayingClosing: (closing: boolean) => void;
  setQueueOpen: (open: boolean) => void;
  renderPanel: (queue: boolean) => string;
  bindPanelEvents: (panel: HTMLElement) => void;
  bindPanelResizer: (resizer: HTMLElement) => void;
  afterPanelChange: () => void;
}

export function createNowPlayingPanel(options: NowPlayingPanelOptions) {
  let restoreExpandedSidebar = false;
  let queueOpenedPanel = false;
  let expansion: Animation | undefined;
  function restoreSidebarAfterClose(): void {
    if (!restoreExpandedSidebar) return;
    restoreExpandedSidebar = false;
    options.setSidebarCompact(false);
  }

  function renderResizer(): HTMLElement {
    const resizer = document.createElement("div");
    resizer.className = "now-playing-resizer";
    resizer.dataset.nowPlayingResizer = "";
    resizer.setAttribute("role", "separator");
    resizer.setAttribute("aria-label", "재생 패널 너비 조절");
    resizer.setAttribute("aria-orientation", "vertical");
    resizer.setAttribute("aria-valuemin", "280");
    resizer.setAttribute("aria-valuemax", String(options.maxNowPlayingWidth()));
    resizer.setAttribute("aria-valuenow", String(Math.min(options.nowPlayingWidth(), options.maxNowPlayingWidth())));
    resizer.tabIndex = 0;
    resizer.title = "드래그하거나 방향키로 패널 크기 조절";
    return resizer;
  }

  function updatePanel(queue: boolean): void {
    const workspace = options.app.querySelector<HTMLElement>(".workspace");
    const slot = workspace?.querySelector<HTMLElement>(".now-playing-slot");
    if (!workspace || !slot) return;
    options.setQueueOpen(queue);
    const template = document.createElement("template");
    template.innerHTML = options.renderPanel(queue);
    const nextPanel = template.content.firstElementChild as HTMLElement | null;
    const existingPanel = slot.querySelector<HTMLElement>(".now-playing-panel");
    if (!nextPanel) return;
    if (existingPanel && existingPanel.className !== nextPanel.className) {
      nextPanel.classList.add("is-panel-switching");
      nextPanel.addEventListener("animationend", () => nextPanel.classList.remove("is-panel-switching"), { once: true });
    }
    existingPanel?.replaceWith(nextPanel);
    if (!existingPanel) slot.append(nextPanel);
    options.bindPanelEvents(nextPanel);
    options.afterPanelChange();
  }

  function close(): void {
    if (options.nowPlayingClosing()) return;
    expansion?.cancel();
    expansion = undefined;
    queueOpenedPanel = false;
    options.setQueueOpen(false);
    const workspace = options.app.querySelector<HTMLElement>(".workspace.has-now-playing");
    const slot = workspace?.querySelector<HTMLElement>(".now-playing-slot");
    if (!workspace || !slot) {
      options.setNowPlayingOpen(false);
      options.setNowPlayingClosing(false);
      restoreSidebarAfterClose();
      options.afterPanelChange();
      return;
    }
    workspace.style.setProperty("--closing-panel-width", `${slot.getBoundingClientRect().width}px`);
    options.setNowPlayingClosing(true);
    workspace.classList.add("is-closing");
    const railContent = workspace.querySelector<HTMLElement>(".now-playing-rail-content");
    if (railContent) railContent.innerHTML = options.renderPanel(false);
    const panel = slot.querySelector<HTMLElement>(".now-playing-panel");
    if (panel) panel.style.transition = "none";
    window.setTimeout(() => {
      options.setNowPlayingOpen(false);
      options.setNowPlayingClosing(false);
      slot.remove();
      workspace.querySelector(".now-playing-resizer")?.remove();
      workspace.classList.remove("has-now-playing", "is-closing");
      restoreSidebarAfterClose();
      options.afterPanelChange();
    }, 290);
  }

  function open(queue = false, dragging = false): void {
    if (options.nowPlayingClosing()) return;
    const workspace = options.app.querySelector<HTMLElement>(".workspace");
    if (!workspace) return;
    const rail = workspace.querySelector<HTMLElement>(".now-playing-rail");
    const preview = rail?.querySelector<HTMLElement>(".now-playing-rail-content > .now-playing-panel");
    const startWidth = rail?.getBoundingClientRect().width ?? 0;
    const expandPreview = !queue && !!preview && (dragging || (startWidth > 25 &&
      !!rail?.matches(":hover, :focus-within") &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches));
    if (options.windowWidth() <= 1000 && !options.sidebarCompact() && !options.sidebarMaximized()) {
      restoreExpandedSidebar = true;
      options.setSidebarAutoCollapsing(true);
      options.setSidebarCompact(true);
      options.app.querySelector(".sidebar")?.classList.add("is-auto-collapsing");
    }
    queueOpenedPanel = queue;
    options.setNowPlayingOpen(true);
    options.setNowPlayingOpening(!expandPreview);
    options.setQueueOpen(queue);
    workspace.classList.add("has-now-playing");
    if (!expandPreview) workspace.classList.add("is-opening");
    const resizer = renderResizer();
    const slot = document.createElement("div");
    slot.className = "now-playing-slot";
    if (expandPreview && preview) slot.append(preview);
    else slot.innerHTML = options.renderPanel(queue);
    workspace.append(resizer, slot);
    const panel = slot.querySelector<HTMLElement>(".now-playing-panel");
    if (expandPreview && panel && dragging) {
      slot.style.setProperty("--drag-preview-width", `${startWidth}px`);
      slot.classList.add("is-rail-dragging");
    }
    if (expandPreview && panel && !dragging) {
      const targetWidth = slot.getBoundingClientRect().width;
      slot.classList.add("is-rail-expanding");
      slot.style.setProperty("--rail-target-width", `${targetWidth}px`);
      expansion = slot.animate([
        { flexBasis: `${startWidth}px`, width: `${startWidth}px` },
        { flexBasis: `${targetWidth}px`, width: `${targetWidth}px` }
      ], { duration: 280, easing: "cubic-bezier(.2,.75,.25,1)" });
      const currentExpansion = expansion;
      const finishExpansion = () => {
        slot.classList.remove("is-rail-expanding");
        slot.style.removeProperty("--rail-target-width");
        if (expansion === currentExpansion) expansion = undefined;
      };
      currentExpansion.onfinish = finishExpansion;
      currentExpansion.oncancel = finishExpansion;
      panel.animate([{ opacity: .8 }, { opacity: 1 }], { duration: 280, easing: "ease-out" });
    }
    if (panel) options.bindPanelEvents(panel);
    options.bindPanelResizer(resizer);
    options.afterPanelChange();
    window.setTimeout(() => {
      workspace.classList.remove("is-opening");
      options.setNowPlayingOpening(false);
    }, 290);
    if (options.sidebarAutoCollapsing()) {
      window.setTimeout(() => {
        options.setSidebarAutoCollapsing(false);
        options.app.querySelector(".sidebar")?.classList.remove("is-auto-collapsing");
      }, 320);
    }
  }

  options.app.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || !(event.target instanceof Element) ||
      !event.target.closest("[data-now-playing-rail-handle]")) return;
    event.preventDefault();
    open(false, true);
    const resizer = options.app.querySelector<HTMLElement>(".now-playing-slot")?.previousElementSibling as HTMLElement | null;
    if (!resizer?.matches("[data-now-playing-resizer]")) return;
    resizer.dispatchEvent(new PointerEvent("pointerdown", {
      bubbles: true, cancelable: true, pointerId: event.pointerId,
      pointerType: event.pointerType, button: event.button, buttons: event.buttons,
      clientX: event.clientX, clientY: event.clientY
    }));
  });

  function showQueue(queue: boolean): void {
    if (options.nowPlayingClosing()) return;
    if (!queue && queueOpenedPanel) {
      close();
      return;
    }
    const panel = options.app.querySelector(".workspace .now-playing-slot .now-playing-panel");
    if (!panel) open(queue);
    else updatePanel(queue);
  }

  return { open, close, showQueue };
}
