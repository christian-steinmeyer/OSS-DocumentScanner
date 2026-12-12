import { describe, expect, it } from 'vitest';
import { acceptCapture, cameraModes, defaultCameraMode, movePage, setDefaultCameraMode } from './cameraDraft';

describe('built-in camera', () => {
    it('reads the saved mode again on launch, independent of temporary switches', () => {
        expect(defaultCameraMode()).toBe('single_page');
        setDefaultCameraMode('multi_page');
        const session = cameraModes(false);
        expect(session).toContain('quick_single_page');
        expect(acceptCapture([], ['a'], 'quick_single_page', -1)).toBe('save');
        expect(defaultCameraMode()).toBe('multi_page');
        setDefaultCameraMode('single_page');
        expect(defaultCameraMode()).toBe('single_page');
        expect(cameraModes(true)).toEqual(['single_page', 'multi_page']);
    });

    it('reviews a single page even with multiple detected rectangles', () => {
        const pages: string[] = [];
        expect(acceptCapture(pages, ['a', 'b'], 'single_page', -1)).toBe('review');
        expect(pages).toEqual(['a']);
    });

    it('keeps scanning after one or several pages, replaces a retake in place and preserves edits when moving it', () => {
        const pages: { image: string; filter?: string }[] = [];
        for (const image of ['a', 'b']) {
            expect(acceptCapture(pages, [{ image }], 'multi_page', -1)).toBe('camera');
            expect(pages.at(-1)?.image).toBe(image);
        }
        expect(acceptCapture(pages, [{ image: 'c' }], 'multi_page', 0)).toBe('review');
        pages[0].filter = 'grayscale';
        expect(movePage(pages, 0, 1)).toBe(1);
        expect(pages).toEqual([{ image: 'b' }, { image: 'c', filter: 'grayscale' }]);
    });
});
