export type RoomPanel = 'chat' | 'participants';

export function toggleRoomPanel(current: RoomPanel | null, target: RoomPanel) {
  return current === target ? null : target;
}
