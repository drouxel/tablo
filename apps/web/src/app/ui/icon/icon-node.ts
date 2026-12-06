export type IconElementAttributes = Readonly<Record<string, string | number>>;

export type IconNode = readonly (readonly [tagName: string, attributes: IconElementAttributes])[];
