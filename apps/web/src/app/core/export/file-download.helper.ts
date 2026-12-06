const FORBIDDEN_CHARACTERS = /[^a-z0-9]+/g;
const COMBINING_MARKS = /\p{M}/gu;
const OBJECT_URL_LIFETIME_MILLISECONDS = 10_000;

/** Nom de fichier sûr : `classement-seniors-m.pdf` ; sans accents ni caractères interdits. */
export function buildExportFileName(label: string, extension: 'pdf' | 'csv'): string {
  const slug = label
    .normalize('NFD')
    .replace(COMBINING_MARKS, '')
    .toLowerCase()
    .replace(FORBIDDEN_CHARACTERS, '-')
    .replace(/^-+|-+$/g, '');
  return `classement-${slug === '' ? 'tableau' : slug}.${extension}`;
}

/** Déclenche le téléchargement d'un fichier généré dans le navigateur. */
export function downloadFile(content: BlobPart, mimeType: string, fileName: string): void {
  const url = URL.createObjectURL(new Blob([content], { type: mimeType }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.style.display = 'none';
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), OBJECT_URL_LIFETIME_MILLISECONDS);
}
