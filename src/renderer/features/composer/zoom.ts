/** "fit" follows the width of the dialog; a number is a fixed size, 1 being 100%. */
export type Zoom = number | "fit";

export const ZOOMS = [0.5, 0.75, 1, 1.5, 2, 4] as const;

/** The next fixed size up or down from the one shown. */
export const zoomStep = (from: number, by: 1 | -1): number =>
  by === 1
    ? (ZOOMS.find((each) => each > from + 0.001) ?? from)
    : (ZOOMS.findLast((each) => each < from - 0.001) ?? from);
