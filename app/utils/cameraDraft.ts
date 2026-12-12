import { ApplicationSettings } from '@nativescript/core';

export type CameraMode = 'single_page' | 'multi_page' | 'quick_single_page';

// Keep the existing Batch preference for upgrades. Quick is session-only.
export function defaultCameraMode(): CameraMode {
    return ApplicationSettings.getBoolean('batchMode', false) ? 'multi_page' : 'single_page';
}

export function setDefaultCameraMode(mode: Exclude<CameraMode, 'quick_single_page'>) {
    ApplicationSettings.setBoolean('batchMode', mode === 'multi_page');
}

export function cameraModes(append: boolean): CameraMode[] {
    return append ? ['single_page', 'multi_page'] : ['single_page', 'multi_page', 'quick_single_page'];
}

export function acceptCapture<T>(pages: T[], captured: T[], mode: CameraMode, retake: number) {
    if (retake >= 0) {
        pages[retake] = captured[0];
        return 'review';
    }
    if (mode === 'single_page') {
        pages.splice(0, pages.length, captured[0]);
        return 'review';
    }
    pages.push(...captured);
    return mode === 'quick_single_page' ? 'save' : 'camera';
}

export function movePage<T>(pages: T[], index: number, delta: number) {
    const target = index + delta;
    if (target < 0 || target >= pages.length) return index;
    pages.splice(target, 0, ...pages.splice(index, 1));
    return target;
}
