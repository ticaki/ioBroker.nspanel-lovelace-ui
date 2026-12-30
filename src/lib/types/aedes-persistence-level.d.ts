declare module 'aedes-persistence-level' {
    import type { Readable } from 'node:stream';
    import type { Level } from 'level';

    /** The part of the persistence that is used in this adapter, the rest belongs to aedes */
    interface LevelPersistence {
        storeRetained(packet: { topic: string }): Promise<void>;
        createRetainedStream(pattern: string): Readable;
        createRetainedStreamCombi(patterns: string[]): Readable;
    }
    function aedesPersistenceLevel(db: Level): LevelPersistence;
    export = aedesPersistenceLevel;
}
