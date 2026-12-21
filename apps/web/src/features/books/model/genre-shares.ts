export type GenreCount = {
  count: number;
  key: string;
  name: string;
};

export type GenreShare = GenreCount & {
  isRemainder: boolean;
  percent: number;
};

const REMAINDER_KEY = "genre-remainder";

export function genreShares({
  assignmentsTotal,
  genres,
  remainderName,
}: {
  assignmentsTotal: number | undefined;
  genres: GenreCount[];
  remainderName: string;
}): GenreShare[] {
  const shownTotal = genres.reduce((sum, genre) => sum + genre.count, 0);
  const total = Math.max(assignmentsTotal ?? shownTotal, shownTotal);
  const toPercent = (count: number) => (total === 0 ? 0 : Math.round((count / total) * 100));

  const shares = genres.map((genre) => ({
    ...genre,
    isRemainder: false,
    percent: toPercent(genre.count),
  }));
  const remainder = total - shownTotal;

  if (remainder === 0) return shares;

  return [
    ...shares,
    {
      count: remainder,
      isRemainder: true,
      key: REMAINDER_KEY,
      name: remainderName,
      percent: toPercent(remainder),
    },
  ];
}
