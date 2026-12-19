declare module 'aedes-persistence-level' {
    import type { AedesPublishPacket } from 'aedes';
    import type { Level } from 'level';
    import type { Readable } from 'node:stream';
    function aedesPersistenceLevel(db: Level): {
        storeRetained(packet: AedesPublishPacket): Promise<void>;
        createRetainedStream(pattern: string): Readable;
        createRetainedStreamCombi(patterns: string[]): Readable;
        destroy(): Promise<void>;
    };
    export = aedesPersistenceLevel;
}
