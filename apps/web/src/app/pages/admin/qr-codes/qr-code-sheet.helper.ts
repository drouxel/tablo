import { buildTableAccessUrl, buildTableNumbers } from '@tablo/domain';

export const LABELS_PER_PAGE = 6;

export interface QrLabelRequest {
  readonly tournamentId: string;
  readonly tableCount: number;
  readonly publicBaseUrl: string;
}

export interface QrLabel {
  readonly tableNumber: number;
  readonly accessUrl: string;
}

/** Construit une étiquette par table, dans l'ordre des numéros, avec l'URL encodée dans son QR code. */
export function buildQrLabels(request: QrLabelRequest): QrLabel[] {
  return buildTableNumbers(request.tableCount).map((tableNumber) => ({
    tableNumber,
    accessUrl: buildTableAccessUrl({
      publicBaseUrl: request.publicBaseUrl,
      tournamentId: request.tournamentId,
      tableNumber,
    }),
  }));
}

/** Répartit les étiquettes en pages de `LABELS_PER_PAGE`, la dernière pouvant être incomplète. */
export function paginateLabels<TLabel>(labels: readonly TLabel[]): TLabel[][] {
  return Array.from({ length: Math.ceil(labels.length / LABELS_PER_PAGE) }, (_unused, pageIndex) =>
    labels.slice(pageIndex * LABELS_PER_PAGE, (pageIndex + 1) * LABELS_PER_PAGE),
  );
}
