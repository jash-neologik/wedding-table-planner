/** Functions the floor plan registers so the toolbar can call them. */
export const canvasApi: { exportPng: () => void; fit: () => void; zoom: (delta: number) => void } = {
  exportPng: () => {},
  fit: () => {},
  zoom: () => {},
}
