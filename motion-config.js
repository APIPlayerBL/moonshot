// Shared by the real player and the local multiplayer protocol.
export const PLAYER_MOVE_SPEED = 7.2;
export const MAX_MOTION_SAMPLE_MS = 200;
// World units per second × milliseconds gives milliworld units.
export const MAX_MOTION_SAMPLE_MM = Math.round(PLAYER_MOVE_SPEED * MAX_MOTION_SAMPLE_MS);
