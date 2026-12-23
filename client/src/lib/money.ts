const rupeeFormat = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });

export const formatRupees = (rupees: number) => rupeeFormat.format(rupees);

export const toPaise = (rupees: number) => Math.round(rupees * 100);

/** Adds in whole paise, because adding rupees as floats drifts. */
export const sumRupees = (amounts: number[]) =>
  amounts.reduce((paise, rupees) => paise + toPaise(rupees), 0) / 100;
