/**
 * Offers data as JSON file for the download.
 *
 * @param fileName suggested name of the file
 * @param data content
 */
export function downloadJson(fileName: string, data: unknown): void {
    const url = URL.createObjectURL(new Blob([`${JSON.stringify(data, null, 2)}\n`], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}
