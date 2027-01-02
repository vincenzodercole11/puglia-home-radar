export interface ScreenPoint<T> {
  item: T;
  x: number;
  y: number;
}

/**
 * Raggruppa i segnaposto che a questo zoom si coprirebbero. I primi della lista fanno
 * da centro del gruppo, quindi l'ordine dato decide chi resta visibile.
 */
export function clusterPoints<T>(points: ScreenPoint<T>[], width: number, height: number): ScreenPoint<T>[][] {
  const groups: ScreenPoint<T>[][] = [];
  for (const point of points) {
    const near = groups.find(
      ([seed]) => Math.abs(seed.x - point.x) < width && Math.abs(seed.y - point.y) < height
    );
    if (near) near.push(point);
    else groups.push([point]);
  }
  return groups;
}
