<script lang="ts">
    import { tick, untrack, type Snippet } from "svelte";
    import PageHeader from "$lib/components/ui/PageHeader.svelte";

    interface Props {
        /** Id for the visible title, which names the surrounding dialog. */
        titleId: string;
        title: string;
        /** Title of the page on top, or null while the first page shows. */
        detailTitle: string | null;
        /** Read out before the title of the page on top. */
        detailContext?: string;
        onClose: () => void;
        /** Go back from the page on top to the first one. */
        onBack: () => void;
        /** Buttons at the end of the first page's header. */
        actions?: Snippet;
        children: Snippet;
        detail: Snippet;
    }

    let {
        titleId,
        title,
        detailTitle,
        detailContext,
        onClose,
        onBack,
        actions,
        children,
        detail,
    }: Props = $props();

    const detailOpen = $derived(detailTitle !== null);

    let detailElement = $state<HTMLElement>();
    let openedFrom: Element | null = null;

    // The covered page is inert, so focus moves to the page on top, and back to
    // the row that opened it. Both are still off screen at that moment, and
    // without `preventScroll` the browser scrolls the dialog sideways to them,
    // on top of the slide.
    function rememberFocus() {
        openedFrom = document.activeElement;
    }

    let wasOpen = false;
    $effect(() => {
        const open = detailOpen;
        if (open === wasOpen) return;
        wasOpen = open;
        untrack(() => {
            void tick().then(() => {
                const target = open
                    ? detailElement?.querySelector("button")
                    : openedFrom;
                if (target instanceof HTMLElement)
                    target.focus({ preventScroll: true });
            });
        });
    });
</script>

<!-- Two full pages on phones: the second one covers the first. -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
    inert={detailOpen}
    onclickcapture={rememberFocus}
    class="flex-1 min-h-0 flex flex-col"
>
    <PageHeader
        {title}
        titleId={detailOpen ? undefined : titleId}
        onBack={onClose}
        {actions}
    />
    {@render children()}
</div>
{#if detailTitle !== null}
    <div
        bind:this={detailElement}
        class="absolute inset-0 flex flex-col bg-zam-backgroundSecondary pt-safe pb-safe"
    >
        <PageHeader
            title={detailTitle}
            context={detailContext}
            {titleId}
            {onBack}
        />
        <div class="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3">
            {@render detail()}
        </div>
    </div>
{/if}
