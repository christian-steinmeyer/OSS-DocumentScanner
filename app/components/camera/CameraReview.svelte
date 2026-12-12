<script lang="ts">
    import { showMenu } from '@nativescript-community/ui-menu';
    import { EventData, View, knownFolders } from '@nativescript/core';
    import { showError } from '@shared/utils/showError';
    import { showModal } from '@shared/utils/svelte/ui';
    import { cropDocumentFromFile } from 'plugin-nativeprocessor';
    import RotableImageView from '~/components/common/RotableImageView.svelte';
    import { lc } from '~/helpers/locale';
    import type { ImportImageData, OCRPage, PageData } from '~/models/OCRDocument';
    import { movePage } from '~/utils/cameraDraft';
    import type { MatricesTypes } from '~/utils/color_matrix';
    import { getImageExportSettings } from '~/utils/constants';
    import { ColorMatricesTypes, getColorMatrix } from '~/utils/matrix';
    import { colors, windowInset } from '~/variables';

    export let pages: PageData[];
    export let index: number;
    export let editing: boolean;
    export let saving: boolean;
    export let back: () => void;
    export let cancel: () => void;
    export let save: () => void;
    export let retake: () => void;

    $: current = pages[index] as OCRPage;
    $: last = pages.length - 1;

    function move(delta: number) {
        index = movePage(pages, index, delta);
        pages = pages;
    }

    function filters(event: EventData) {
        showMenu({
            anchor: event.object as View,
            items: ColorMatricesTypes.map(({ id }) => ({
                title: lc(id),
                checked: current.colorType === id,
                onSelect: () => {
                    const colorType = id as MatricesTypes;
                    pages[index] = { ...current, colorType, colorMatrix: getColorMatrix(colorType) };
                }
            }))
        });
    }

    async function crop() {
        if (editing || saving) return;
        editing = true;
        try {
            const item: ImportImageData = {
                imagePath: current.sourceImagePath,
                imageWidth: current.sourceImageWidth,
                imageHeight: current.sourceImageHeight,
                imageRotation: current.sourceImageRotation,
                quads: JSON.parse(JSON.stringify([current.crop])),
                undos: [],
                redos: []
            };
            const page = (await import('~/components/ModalImportImages.svelte')).default;
            const result: ImportImageData[] = await showModal({ page, fullscreen: true, props: { items: [item] } });
            const quad = result?.[0]?.quads?.[0];
            if (!quad) return;
            const { imageFormat, imageQuality } = getImageExportSettings();
            const [image] = await cropDocumentFromFile(current.sourceImagePath, [quad], {
                transforms: current.transforms,
                saveInFolder: knownFolders.temp().path,
                fileName: `review_${Date.now()}.${imageFormat}`,
                compressFormat: imageFormat,
                compressQuality: imageQuality
            });
            if (image) pages[index] = { ...current, ...image, crop: quad };
        } catch (error) {
            showError(error);
        } finally {
            editing = false;
        }
    }
</script>

<gridlayout
    backgroundColor={$colors.colorBackground}
    isUserInteractionEnabled={!editing && !saving}
    paddingBottom={$windowInset.bottom + 8}
    paddingTop={$windowInset.top + 8}
    rows="auto,*,auto,auto,auto">
    <gridlayout columns="auto,*,auto">
        <uibutton text={lc('back_to_camera')} variant="text" on:tap={back} />
        <uibutton col={2} text={lc('cancel')} variant="text" on:tap={cancel} />
    </gridlayout>
    {#key current?.imagePath}
        <RotableImageView item={current} row={1} src={current?.imagePath} stretch="aspectFit" zoomable={true} />
    {/key}
    <gridlayout columns="auto,*,auto" row={2}>
        {#if last > 0}
            <uibutton accessibilityLabel={lc('previous_page')} isEnabled={index > 0} text="‹" variant="text" on:tap={() => (index = Math.max(0, index - 1))} />
        {/if}
        <label col={1} text={lc('review_scan') + '  ' + (index + 1) + ' / ' + pages.length} textAlignment="center" verticalAlignment="center" />
        {#if last > 0}
            <uibutton accessibilityLabel={lc('following_page')} col={2} isEnabled={index < last} text="›" variant="text" on:tap={() => (index = Math.min(last, index + 1))} />
        {/if}
    </gridlayout>
    <gridlayout columns="*,*,*" row={3}>
        <uibutton text={lc('crop')} variant="text" on:tap={crop} />
        <uibutton col={1} text={lc('filters')} variant="text" on:tap={filters} />
        <uibutton col={2} text={lc('retake')} variant="text" on:tap={retake} />
    </gridlayout>
    <gridlayout columns="*,*,*" row={4}>
        {#if last > 0}
            <uibutton isEnabled={index > 0} text={lc('move_left')} variant="text" on:tap={() => move(-1)} />
            <uibutton col={1} isEnabled={index < last} text={lc('move_right')} variant="text" on:tap={() => move(1)} />
        {/if}
        {#if saving || editing}
            <activityindicator busy={true} col={2} height={24} width={24} />
        {:else}
            <uibutton col={2} text={lc('save')} on:tap={save} />
        {/if}
    </gridlayout>
</gridlayout>
