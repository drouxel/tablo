const FIRST_PLACE = 1;

/** Rang affiché : « 1 » pour une place unique, « 3e–4e » pour des ex-æquo. */
export function formatPlaceRange(placeFrom: number, placeTo: number): string {
  return placeFrom === placeTo
    ? String(placeFrom)
    : `${formatOrdinal(placeFrom)}–${formatOrdinal(placeTo)}`;
}

function formatOrdinal(place: number): string {
  return place === FIRST_PLACE ? '1er' : `${place}e`;
}
