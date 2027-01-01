// The same priority determines whether Back is available and what one press will close.
interface Layers {
  status: { isOpen: boolean; back(): void };
  popup: { panel: unknown; close(): void };
  overlay: { shown: unknown; back(): void };
  media: { opened: unknown; close(): void };
  room: unknown;
  showRoom(id: undefined): void;
}

export function topLayer(map: Layers): (() => void) | undefined {
  if (map.status.isOpen) return () => map.status.back();
  if (map.popup.panel) return () => map.popup.close();
  if (map.overlay.shown) return () => map.overlay.back();
  if (map.media.opened) return () => map.media.close();
  if (map.room) return () => map.showRoom(undefined);
  return undefined;
}
