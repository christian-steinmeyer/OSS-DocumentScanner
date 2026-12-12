import { File } from '@nativescript/core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { OCRDocument, OCRPage, setDocumentsService } from './OCRDocument';
import { EVENT_DOCUMENT_ADDED, EVENT_DOCUMENT_PAGES_ADDED, EVENT_DOCUMENT_UPDATED } from '~/utils/constants';

vi.mock('~/utils/images.common', () => ({}));
vi.mock('./PKPass', () => ({}));

afterEach(() => vi.restoreAllMocks());

function setup() {
    // Model the SQLite transaction around the real document save and event code.
    const rows = new Set<string>();
    const pages = new Map<string, OCRPage>();
    let inTransaction = false;
    const transaction = async (write: () => Promise<void>) => {
        const before = [...pages.keys()];
        const docs = [...rows];
        inTransaction = true;
        try {
            await write();
        } catch (error) {
            for (const id of pages.keys()) if (!before.includes(id)) pages.delete(id);
            for (const id of rows) if (!docs.includes(id)) rows.delete(id);
            throw error;
        } finally {
            inTransaction = false;
        }
    };
    const query = vi.fn(async () => []);
    const notifications: string[] = [];
    const notify = vi.fn(({ eventName }) => notifications.push(inTransaction ? 'premature' : eventName));
    const update = vi.fn(async (doc, data) => Object.assign(doc, data));
    const createPage = vi.fn(async (page: OCRPage) => {
        pages.set(page.id, page);
        return page;
    });
    const copy = vi.fn(async () => true);
    vi.spyOn(File, 'fromPath').mockImplementation((path) => ({ path, copy, size: 12 }) as any);
    const dir = { path: 'library/scan', getFolder: (path) => ({ path, remove: vi.fn() }) };
    setDocumentsService({
        dataFolder: { getFolder: () => dir, path: 'library' },
        db: { db: { transaction }, query },
        documentRepository: {
            createDocument: async ({ id }) => {
                rows.add(id);
                const doc = new OCRDocument(id);
                doc.pages = [];
                return doc;
            },
            update
        },
        pageRepository: { createPage },
        notify
    } as any);
    return { notifications, notify, rows, pages, update, createPage, copy, query };
}

const draft = [
    { name: 'two', imagePath: 'two.jpg' },
    { name: 'one', imagePath: 'one.jpg' }
];

describe('camera save boundary', () => {
    it.each(['copy', 'page', 'order'])('rolls back a failed %s and retries with one row and one initial event', async (step) => {
        const service = setup();
        const error = new Error('disk full');
        if (step === 'copy') service.copy.mockRejectedValueOnce(error);
        if (step === 'page') service.createPage.mockRejectedValueOnce(error);
        if (step === 'order') service.update.mockRejectedValueOnce(error);
        await expect(OCRDocument.saveCameraDraft(draft)).rejects.toThrow('disk full');
        expect(service.rows.size).toBe(0);
        expect(service.pages.size).toBe(0);
        expect(service.notifications).toEqual([]);
        const doc = await OCRDocument.saveCameraDraft(draft);
        expect(doc.pages.map((p) => p.name)).toEqual(['two', 'one']);
        expect(service.rows.size).toBe(1);
        expect(service.pages.size).toBe(2);
        expect(service.notifications).toEqual([EVENT_DOCUMENT_ADDED]);
    });

    it('includes folder membership in the transaction before announcing a new document', async () => {
        const service = setup();
        const folder = { id: 12 } as any;
        service.query.mockRejectedValueOnce(new Error('folder write failed'));
        await expect(OCRDocument.saveCameraDraft(draft, null, folder)).rejects.toThrow('folder write failed');
        expect(service.rows.size).toBe(0);
        expect(service.notifications).toEqual([]);
        const doc = await OCRDocument.saveCameraDraft(draft, null, folder);
        expect(doc.folders).toEqual([12]);
        expect(service.rows.size).toBe(1);
        expect(service.notifications).toEqual([EVENT_DOCUMENT_ADDED]);
    });

    it('leaves the live append target untouched through a failed order update', async () => {
        const service = setup();
        const original = new OCRDocument('existing');
        const old = { id: 'old', name: 'old' } as OCRPage;
        original.pages = [old];
        service.update.mockRejectedValueOnce(new Error('disk full'));
        await expect(OCRDocument.saveCameraDraft(draft, original)).rejects.toThrow('disk full');
        expect(original.pages).toEqual([old]);
        expect(service.pages.size).toBe(0);
        expect(service.notifications).toEqual([]);
        expect(await OCRDocument.saveCameraDraft(draft, original)).toBe(original);
        expect(original.pages.map((p) => p.name)).toEqual(['old', 'two', 'one']);
        expect(original.pagesOrder).toEqual(original.pages.map((p) => p.id));
        expect(service.pages.size).toBe(2);
        expect(service.rows.size).toBe(0);
        expect(service.notifications).toEqual([EVENT_DOCUMENT_PAGES_ADDED, EVENT_DOCUMENT_UPDATED]);
    });

    it('does not expose a committed scan as retryable when a listener throws', async () => {
        const service = setup();
        vi.spyOn(console, 'error').mockImplementation(() => {});
        service.notify.mockImplementationOnce(() => {
            throw new Error('listener failure');
        });
        const doc = await OCRDocument.saveCameraDraft(draft);
        expect(doc.pages).toHaveLength(2);
        expect(service.notify).toHaveBeenCalledOnce();
    });
});
