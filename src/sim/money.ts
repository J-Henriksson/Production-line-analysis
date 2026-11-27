// How money is written on screen. Swedish kronor throughout.

/** For figures that stand on their own: 2.38 M, 61 k, 1 260. */
export const fmtSEK = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(2)} M` : n >= 1e4 ? `${Math.round(n / 1000)} k` : Math.round(n).toLocaleString('sv-SE'));

/** For labels on the map, where space is short: 2.38M, 61k, 1.3k, 310. */
export const sek = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(2)}M` : n >= 1e4 ? `${Math.round(n / 1000)}k` : n >= 1000 ? `${(n / 1000).toFixed(1)}k` : `${Math.round(n)}`);
