/** the part of `pngjs` the adapter uses (the package has no types of its own) */
declare module 'pngjs' {
    export const PNG: {
        sync: {
            /** decodes a PNG to RGBA with 8 bits a channel */
            read(buffer: Buffer, options?: { checkCRC?: boolean }): { width: number; height: number; data: Buffer };
        };
    };
}
